// Sandbox Mode DOM serialiser.
//
// Produces a single self-contained HTML string from a live, fully-rendered page:
//   - clones the rendered DOM (so SPA-injected content is captured, not raw source)
//   - strips every <script> (the clone is frozen — no app JS runs in it)
//   - strips <link> resource hints (preload / modulepreload / prefetch / etc.) that
//     point at the app's JS bundles and other assets we don't inline. The scripts
//     they preload are already stripped, so left in place they only fire doomed
//     network requests — and because the clone is served from a Blob URL, a
//     root-relative href like /javascript/bundles/mstr-vi-react-*.js resolves
//     against the player's origin and 404s (the symptom on SPA targets like the
//     MicroStrategy / Strategy Library).
//   - strips Content-Security-Policy <meta> tags (otherwise they would block the
//     injected runtime, silently killing click-to-edit / navigation / analytics)
//   - inlines stylesheets, @imports, fonts, and images as data: URIs so the file
//     renders with ZERO external requests
//   - injects the Sandbox runtime as the only surviving <script>
//
// The serialiser is framework-agnostic. Asset fetching is injected as `fetchAsset`
// so it can run two ways:
//   - in the extension content script, delegating cross-origin fetches to the
//     background service worker (host_permissions: <all_urls>, no new permission)
//   - in a plain page context (the spike harness + paste-in console snippet),
//     using window.fetch directly
//
// fetchAsset(url) => Promise<{ ok, contentType, base64, text } | { ok:false }>
//
// Asset-heavy SPAs (e.g. Mosaic Studio) can reference multi-MB assets at many
// url() sites; inlining them naively builds a string past V8's ~512MB max length
// (RangeError: Invalid string length). Two budgets prevent that and are reported
// back as diagnostics: a per-asset cap and a total projected-output cap. Over
// budget, an asset is left as its original URL (counted in stats.skippedLarge)
// rather than crashing the capture.

const MAX_ASSET_BYTES = 3 * 1024 * 1024 // skip inlining any single asset bigger than this (pre-base64)
const MAX_TOTAL_INLINE_BYTES = 80 * 1024 * 1024 // cap total inlined output (well under the 200MB Storage limit and V8's string cap)

async function serializeSandbox(doc, opts) {
  const options = opts || {}
  const runtimeScript = options.runtimeScript || ''
  const baseHref = doc.baseURI || (doc.location && doc.location.href) || ''

  // Look for things Sandbox capture structurally can't reproduce, so the UI can warn
  // the user in plain language BEFORE they wonder why the clone looks off. Read from
  // the live page (pre-clone) so sizes/visibility are accurate. Best-effort only.
  const warnings = collectCaptureWarnings(doc)

  // Shared inlining context: fetch fn, budgets, and running diagnostics. Every
  // asset fetch bumps a counter and reports progress, so the capture UI can show a
  // determinate-ish bar (estTotal is a lower bound; CSS-internal url()s add more,
  // so callers should clamp at 100%).
  const ctx = {
    maxAsset: options.maxAssetBytes || MAX_ASSET_BYTES,
    budget: options.maxTotalBytes || MAX_TOTAL_INLINE_BYTES,
    outBytes: 0, // projected bytes added to the output by inlined data URIs
    stats: { inlined: 0, skippedLarge: 0, failed: 0 },
    onProgress: options.onProgress,
    done: 0,
    estTotal: 1,
  }
  const rawFetch = options.fetchAsset || defaultFetchAsset
  ctx.fetchAsset = async (url) => {
    const r = await rawFetch(url)
    ctx.done++
    if (ctx.onProgress) ctx.onProgress(ctx.done, ctx.estTotal)
    return r
  }

  // Capture CSS that lives only in the CSSOM BEFORE cloning (the live <style>
  // elements still have a `.sheet`; the clones won't). CSS-in-JS libraries
  // (emotion / styled-components / MUI in production) inject rules via
  // `sheet.insertRule(...)`, which leaves the <style> element's textContent EMPTY —
  // so a naive clone loses those rules (e.g. MUI's SvgIcon sizing → unsized black
  // icons). Recover them from `sheet.cssRules` in document order.
  const recoveredStyleCss = Array.from(doc.querySelectorAll('style')).map((el) => {
    if (el.textContent && el.textContent.trim()) return null // has its own text — keep as-is
    try {
      const rules = el.sheet && el.sheet.cssRules
      if (rules && rules.length) return Array.from(rules).map((r) => r.cssText).join('\n')
    } catch {
      /* cross-origin / inaccessible sheet */
    }
    return null
  })
  // Constructable stylesheets adopted on the document aren't <style>/<link> at all.
  const adoptedCss = readAdoptedCss(doc)

  // Clone the *rendered* DOM. Captures what the app actually painted, including
  // anything an SPA injected after load — the whole point of Sandbox Mode.
  const root = doc.documentElement.cloneNode(true)

  // Fill the emptied CSS-in-JS <style> clones with their recovered rules (same
  // document order → indices align with the live query above).
  const cloneStyles = Array.from(root.querySelectorAll('style'))
  recoveredStyleCss.forEach((css, i) => {
    if (css != null && cloneStyles[i]) cloneStyles[i].textContent = css
  })
  // Append any adopted stylesheet rules as a real <style> so they survive.
  if (adoptedCss) {
    const st = doc.createElement('style')
    st.setAttribute('data-sandbox-adopted', '1')
    st.textContent = adoptedCss
    const head = root.querySelector('head') || root
    head.appendChild(st)
  }

  // Lower-bound estimate of asset fetches, for the progress bar.
  ctx.estTotal =
    root.querySelectorAll('link[rel~="stylesheet"][href]').length +
    root.querySelectorAll('img[src]').length +
    root.querySelectorAll('image').length +
    root.querySelectorAll('[style*="url("]').length || 1

  // 1. Strip all scripts. The clone must never run the original app's JS.
  root.querySelectorAll('script').forEach((n) => n.remove())

  // 2. Strip CSP meta tags. A carried-over policy that forbids inline scripts
  //    would block our injected runtime. Also drop <base> so no relative URL
  //    silently resolves to the network after we have inlined everything.
  root.querySelectorAll('meta[http-equiv]').forEach((m) => {
    const v = (m.getAttribute('http-equiv') || '').toLowerCase()
    if (v === 'content-security-policy' || v === 'x-content-security-policy') m.remove()
  })
  root.querySelectorAll('base').forEach((b) => b.remove())

  // 3. Inline stylesheets (<link rel=stylesheet>) and process their url() refs.
  const links = Array.from(root.querySelectorAll('link[rel~="stylesheet"][href]'))
  for (const link of links) {
    const href = absUrl(link.getAttribute('href'), baseHref)
    const asset = href ? await ctx.fetchAsset(href) : { ok: false }
    const style = doc.createElement('style')
    if (asset.ok && typeof asset.text === 'string') {
      style.textContent = await inlineCssUrls(asset.text, href, ctx, new Set())
    } else {
      ctx.stats.failed++
      // Couldn't fetch (CORS / network) — leave a marker so it's visible in the
      // output rather than a mystery missing-styles bug.
      style.textContent = `/* sandbox: failed to inline ${href} */`
    }
    const media = link.getAttribute('media')
    if (media) style.setAttribute('media', media)
    link.replaceWith(style)
  }

  // 3b. Drop every remaining <link> (stylesheets became <style> above). What's left
  //     is resource hints — preload / modulepreload / prefetch / prerender /
  //     preconnect / dns-prefetch — plus icons and manifests. They fetch assets we
  //     don't inline (chiefly the app's JS bundles, which we strip), so left in the
  //     clone they only fire failing requests. On a Blob-served page a root-relative
  //     href resolves against the player's origin and 404s (e.g. MicroStrategy's
  //     /javascript/bundles/mstr-vi-react-*.js). Remove them all.
  root.querySelectorAll('link').forEach((l) => l.remove())

  // 4. Process url() refs inside existing inline <style> blocks.
  for (const style of Array.from(root.querySelectorAll('style'))) {
    if (style.textContent && /url\(/i.test(style.textContent)) {
      style.textContent = await inlineCssUrls(style.textContent, baseHref, ctx, new Set())
    }
  }

  // 5. Inline <img> sources (src + srcset) as data URIs.
  for (const img of Array.from(root.querySelectorAll('img'))) {
    const src = img.getAttribute('src')
    if (src && !src.startsWith('data:')) {
      const dataUri = await assetToDataUri(absUrl(src, baseHref), ctx)
      if (dataUri) img.setAttribute('src', dataUri)
    }
    // srcset can't carry data URIs cleanly across descriptors; drop it so the
    // browser falls back to the (now-inlined) src instead of refetching.
    if (img.hasAttribute('srcset')) img.removeAttribute('srcset')
    img.removeAttribute('loading')
  }
  // SVG <image href> too.
  for (const im of Array.from(root.querySelectorAll('image'))) {
    const href = im.getAttribute('href') || im.getAttribute('xlink:href')
    if (href && !href.startsWith('data:')) {
      const dataUri = await assetToDataUri(absUrl(href, baseHref), ctx)
      if (dataUri) {
        im.setAttribute('href', dataUri)
        im.removeAttribute('xlink:href')
      }
    }
  }

  // 6. Inline url() refs inside style="" attributes (e.g. background-image).
  for (const el of Array.from(root.querySelectorAll('[style*="url("]'))) {
    const css = el.getAttribute('style')
    el.setAttribute('style', await inlineCssUrls(css, baseHref, ctx, new Set()))
  }

  // 7. Inject the runtime as the only surviving script, just before </body>.
  if (runtimeScript) {
    const s = doc.createElement('script')
    s.setAttribute('data-sandbox-runtime', '1')
    s.textContent = runtimeScript
    const body = root.querySelector('body') || root
    body.appendChild(s)
  }

  // Broad styling loss (many blocked cross-origin stylesheets/fonts) is a "capture
  // may look wrong" case worth flagging too — but only once the count is high enough
  // that it's real breakage, not one stray tracking asset.
  if (ctx.stats.failed >= 3) {
    warnings.push(
      `${ctx.stats.failed} styling files couldn't be loaded (blocked by the site or network), ` +
        'so the clone may look different from the live page.',
    )
  }

  const html = '<!DOCTYPE html>\n' + root.outerHTML
  return { html, bytes: utf8Bytes(html), stats: ctx.stats, warnings }
}

// Plain-language heads-up about content Sandbox capture can't fully reproduce.
// Returns an array of user-facing sentences (empty when the page looks fully
// capturable). Detection is best-effort and must never throw into a capture.
function collectCaptureWarnings(doc) {
  const warnings = []
  try {
    // Charts/maps/dashboards drawn on <canvas> are live pixels, not DOM — the clone
    // copies the element but not what was painted, so they render blank.
    const canvases = Array.from(doc.querySelectorAll('canvas')).filter((c) => {
      if (typeof c.getClientRects === 'function' && c.getClientRects().length === 0) return false
      const w = c.width || c.clientWidth || 0
      const h = c.height || c.clientHeight || 0
      return w >= 64 && h >= 48
    })
    if (canvases.length) {
      const n = canvases.length
      warnings.push(
        `This page draws ${n === 1 ? 'a chart or graphic' : `${n} charts or graphics`} as live pixels ` +
          `on a canvas. Sandbox capture copies the page's structure, not canvas pixels, so ` +
          `${n === 1 ? 'it' : 'they'} may appear blank in the clone.`,
      )
    }
    // Content embedded from another site (a cross-origin iframe) lives outside this
    // page and can't be serialised, so that section won't appear in the clone.
    const origin = safeOrigin(baseUri(doc))
    const foreign = Array.from(doc.querySelectorAll('iframe[src]')).filter((f) => {
      if (typeof f.getClientRects === 'function' && f.getClientRects().length === 0) return false
      const o = safeOrigin(f.getAttribute('src'), baseUri(doc))
      return origin && o && o !== origin
    })
    if (foreign.length) {
      warnings.push(
        'Part of this page is embedded from another site (an iframe). That content lives ' +
          "outside the page and can't be captured, so it may be missing from the clone.",
      )
    }
  } catch {
    /* detection is best-effort — never block a capture */
  }
  return warnings
}

function baseUri(doc) {
  return doc.baseURI || (doc.location && doc.location.href) || ''
}

function safeOrigin(url, base) {
  if (!url) return null
  try {
    return new URL(url, base || undefined).origin
  } catch {
    return null
  }
}

// Replace url(...) and @import refs in a CSS string with inlined data URIs / CSS.
// `seen` guards against @import cycles. Honours the context's output budget.
async function inlineCssUrls(cssText, baseUrl, ctx, seen) {
  let css = cssText
  // A single stylesheet already near the budget can't be url-processed without
  // risking the string-length cap — leave it untouched rather than crash.
  if (css.length > ctx.budget) return css

  // 7a. Resolve @import "..." / @import url(...) by fetching and inlining.
  const imports = matchAll(css, /@import\s+(?:url\(\s*)?["']?([^"')]+)["']?\s*\)?[^;]*;/gi)
  for (const m of imports) {
    const importUrl = absUrl(m[1], baseUrl)
    let replacement = ''
    if (importUrl && !seen.has(importUrl)) {
      seen.add(importUrl)
      const asset = await ctx.fetchAsset(importUrl)
      if (asset.ok && typeof asset.text === 'string') {
        replacement = await inlineCssUrls(asset.text, importUrl, ctx, seen)
      } else {
        ctx.stats.failed++
      }
    }
    css = css.replace(m[0], replacement)
  }

  // 7b. Inline url() references (fonts, background images). De-dupe so an asset
  //     referenced many times is fetched once, and budget by PROJECTED output
  //     (data-URI length × occurrences) — the multiplication is what blows the
  //     string-length limit on asset-heavy pages.
  const urls = matchAll(css, /url\(\s*(["']?)([^"')]+)\1\s*\)/gi)
  const unique = new Map()
  for (const m of urls) {
    const raw = m[2].trim()
    if (!raw || raw.startsWith('data:') || raw.startsWith('#')) continue
    if (!unique.has(raw)) unique.set(raw, null)
  }
  for (const raw of unique.keys()) {
    const dataUri = await assetToDataUri(absUrl(raw, baseUrl), ctx, /*chargeBudget=*/ false)
    if (!dataUri) continue
    const occurrences = css.split(raw).length - 1
    const projected = dataUri.length * Math.max(1, occurrences)
    if (ctx.outBytes + projected > ctx.budget) {
      ctx.stats.skippedLarge++
      continue // leave original url() — keeps the file under the cap
    }
    ctx.outBytes += projected
    unique.set(raw, dataUri)
  }
  css = css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (full, _q, raw) => {
    const data = unique.get(raw.trim())
    return data ? `url(${data})` : full
  })

  return css
}

// Fetch an asset and return a data: URI, enforcing the per-asset cap. When
// `chargeBudget` is true the asset's bytes are charged against the output budget
// (single-use sites like <img>); CSS url() sites charge later, by occurrence.
async function assetToDataUri(url, ctx, chargeBudget) {
  if (!url) return null
  const asset = await ctx.fetchAsset(url)
  if (!asset.ok || !asset.base64) {
    ctx.stats.failed++
    return null
  }
  const approxBytes = Math.floor(asset.base64.length * 0.75)
  if (approxBytes > ctx.maxAsset) {
    ctx.stats.skippedLarge++
    return null
  }
  const ct = asset.contentType || guessType(url)
  const dataUri = `data:${ct};base64,${asset.base64}`
  if (chargeBudget !== false) {
    if (ctx.outBytes + dataUri.length > ctx.budget) {
      ctx.stats.skippedLarge++
      return null
    }
    ctx.outBytes += dataUri.length
  }
  ctx.stats.inlined++
  return dataUri
}

// ── helpers ──────────────────────────────────────────────────────────────────

// Concatenated cssText of the document's adopted (constructable) stylesheets, or ''.
function readAdoptedCss(doc) {
  try {
    const sheets = doc.adoptedStyleSheets || []
    return Array.from(sheets)
      .map((s) => {
        try {
          return Array.from(s.cssRules).map((r) => r.cssText).join('\n')
        } catch {
          return ''
        }
      })
      .filter(Boolean)
      .join('\n')
  } catch {
    return ''
  }
}

function absUrl(url, base) {
  if (!url) return ''
  try {
    return new URL(url, base || undefined).href
  } catch {
    return url
  }
}

function matchAll(str, re) {
  const out = []
  let m
  while ((m = re.exec(str)) !== null) {
    out.push(m)
    if (m.index === re.lastIndex) re.lastIndex++
  }
  return out
}

function guessType(url) {
  const u = url.split('?')[0].toLowerCase()
  if (u.endsWith('.woff2')) return 'font/woff2'
  if (u.endsWith('.woff')) return 'font/woff'
  if (u.endsWith('.ttf')) return 'font/ttf'
  if (u.endsWith('.otf')) return 'font/otf'
  if (u.endsWith('.svg')) return 'image/svg+xml'
  if (u.endsWith('.png')) return 'image/png'
  if (u.endsWith('.jpg') || u.endsWith('.jpeg')) return 'image/jpeg'
  if (u.endsWith('.gif')) return 'image/gif'
  if (u.endsWith('.webp')) return 'image/webp'
  return 'application/octet-stream'
}

function utf8Bytes(str) {
  return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(str).length : str.length
}

// Default asset fetch for plain page / console contexts. The extension passes its
// own background-bridged implementation instead.
async function defaultFetchAsset(url) {
  try {
    // Default (same-origin) credentials mode: cookies ride along for same-origin
    // assets, while cross-origin CDN assets with a wildcard CORS header stay
    // readable (forcing `include` would break wildcard `Access-Control-Allow-Origin`).
    const r = await fetch(url)
    if (!r.ok) return { ok: false }
    const contentType = (r.headers.get('content-type') || '').split(';')[0]
    const buf = await r.arrayBuffer()
    return {
      ok: true,
      contentType,
      base64: bufferToBase64(buf),
      text: new TextDecoder('utf-8').decode(buf),
    }
  } catch {
    return { ok: false }
  }
}

function bufferToBase64(buf) {
  const bytes = new Uint8Array(buf)
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

// Dual-use export: ES module for the extension build; global for injection into a
// page (the spike harness strips the export line and reads window.__DS_serialize).
if (typeof window !== 'undefined') {
  window.__DS_serializeSandbox = serializeSandbox
  window.__DS_defaultFetchAsset = defaultFetchAsset
}

export { serializeSandbox, defaultFetchAsset }
