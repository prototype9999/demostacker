// Sandbox Mode DOM serialiser.
//
// Produces a single self-contained HTML string from a live, fully-rendered page:
//   - clones the rendered DOM (so SPA-injected content is captured, not raw source)
//   - strips every <script> (the clone is frozen — no app JS runs in it)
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

async function serializeSandbox(doc, opts) {
  const options = opts || {}
  const fetchAsset = options.fetchAsset || defaultFetchAsset
  const runtimeScript = options.runtimeScript || ''
  const baseHref = doc.baseURI || (doc.location && doc.location.href) || ''

  // Clone the *rendered* DOM. Captures what the app actually painted, including
  // anything an SPA injected after load — the whole point of Sandbox Mode.
  const root = doc.documentElement.cloneNode(true)

  // 1. Strip all scripts. The clone must never run the original app's JS.
  root.querySelectorAll('script').forEach((n) => n.remove())

  // 2. Strip CSP meta tags. A carried-over policy that forbids inline scripts
  //    would block our injected runtime. Also drop <base> so no relative URL
  //    silently resolves to the network after we have inlined everything.
  root
    .querySelectorAll('meta[http-equiv]')
    .forEach((m) => {
      const v = (m.getAttribute('http-equiv') || '').toLowerCase()
      if (v === 'content-security-policy' || v === 'x-content-security-policy') m.remove()
    })
  root.querySelectorAll('base').forEach((b) => b.remove())

  // 3. Inline stylesheets (<link rel=stylesheet>) and process their url() refs.
  const links = Array.from(root.querySelectorAll('link[rel~="stylesheet"][href]'))
  for (const link of links) {
    const href = absUrl(link.getAttribute('href'), baseHref)
    const asset = href ? await fetchAsset(href) : { ok: false }
    const style = doc.createElement('style')
    if (asset.ok && typeof asset.text === 'string') {
      style.textContent = await inlineCssUrls(asset.text, href, fetchAsset, new Set())
    } else {
      // Couldn't fetch (CORS / network) — leave a marker so it's visible in the
      // output rather than a mystery missing-styles bug.
      style.textContent = `/* sandbox: failed to inline ${href} */`
    }
    // Preserve media attribute if present.
    const media = link.getAttribute('media')
    if (media) style.setAttribute('media', media)
    link.replaceWith(style)
  }

  // 4. Process url() refs inside existing inline <style> blocks.
  for (const style of Array.from(root.querySelectorAll('style'))) {
    if (style.textContent && /url\(/i.test(style.textContent)) {
      style.textContent = await inlineCssUrls(style.textContent, baseHref, fetchAsset, new Set())
    }
  }

  // 5. Inline <img> sources (src + srcset) as data URIs.
  for (const img of Array.from(root.querySelectorAll('img'))) {
    const src = img.getAttribute('src')
    if (src && !src.startsWith('data:')) {
      const dataUri = await assetToDataUri(absUrl(src, baseHref), fetchAsset)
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
      const dataUri = await assetToDataUri(absUrl(href, baseHref), fetchAsset)
      if (dataUri) {
        im.setAttribute('href', dataUri)
        im.removeAttribute('xlink:href')
      }
    }
  }

  // 6. Inline url() refs inside style="" attributes (e.g. background-image).
  for (const el of Array.from(root.querySelectorAll('[style*="url("]'))) {
    const css = el.getAttribute('style')
    el.setAttribute('style', await inlineCssUrls(css, baseHref, fetchAsset, new Set()))
  }

  // 7. Inject the runtime as the only surviving script, just before </body>.
  if (runtimeScript) {
    const s = doc.createElement('script')
    s.setAttribute('data-sandbox-runtime', '1')
    s.textContent = runtimeScript
    const body = root.querySelector('body') || root
    body.appendChild(s)
  }

  const html = '<!DOCTYPE html>\n' + root.outerHTML
  return { html, bytes: utf8Bytes(html) }
}

// Replace url(...) and @import refs in a CSS string with inlined data URIs / CSS.
// `seen` guards against @import cycles. Depth is bounded by the seen-set growth.
async function inlineCssUrls(cssText, baseUrl, fetchAsset, seen) {
  let css = cssText

  // 7a. Resolve @import "..." / @import url(...) by fetching and inlining.
  const imports = matchAll(css, /@import\s+(?:url\(\s*)?["']?([^"')]+)["']?\s*\)?[^;]*;/gi)
  for (const m of imports) {
    const importUrl = absUrl(m[1], baseUrl)
    let replacement = ''
    if (importUrl && !seen.has(importUrl)) {
      seen.add(importUrl)
      const asset = await fetchAsset(importUrl)
      if (asset.ok && typeof asset.text === 'string') {
        replacement = await inlineCssUrls(asset.text, importUrl, fetchAsset, seen)
      }
    }
    css = css.replace(m[0], replacement)
  }

  // 7b. Inline url(...) references (fonts, background images).
  const urls = matchAll(css, /url\(\s*(["']?)([^"')]+)\1\s*\)/gi)
  // De-dupe so a font referenced many times is fetched once.
  const unique = new Map()
  for (const m of urls) {
    const raw = m[2].trim()
    if (!raw || raw.startsWith('data:') || raw.startsWith('#')) continue
    if (!unique.has(raw)) unique.set(raw, null)
  }
  for (const raw of unique.keys()) {
    const dataUri = await assetToDataUri(absUrl(raw, baseUrl), fetchAsset)
    if (dataUri) unique.set(raw, dataUri)
  }
  css = css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (full, _q, raw) => {
    const key = raw.trim()
    const data = unique.get(key)
    return data ? `url(${data})` : full
  })

  return css
}

async function assetToDataUri(url, fetchAsset) {
  if (!url) return null
  const asset = await fetchAsset(url)
  if (!asset.ok || !asset.base64) return null
  const ct = asset.contentType || guessType(url)
  return `data:${ct};base64,${asset.base64}`
}

// ── helpers ──────────────────────────────────────────────────────────────────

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
