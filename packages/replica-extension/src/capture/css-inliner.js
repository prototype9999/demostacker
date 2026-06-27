// The most involved capture module: modern apps load CSS from many sources, all
// of which must be inlined before serialisation or the captured screen renders
// broken. Handles external stylesheets, in-DOM <style> blocks (including
// CSS-in-JS injected at runtime), url() refs (fonts/images), and ::before/
// ::after pseudo-elements (extracted from the live DOM via getComputedStyle).

import { fetchWithFallback, inlineAsset, pooled } from './net.js'

// How many asset fetches to run concurrently. Overlapping requests turns a heavy
// page's hundreds of url() refs from a minutes-long serial crawl into seconds.
const CONCURRENCY = 6

export async function inlineAllCSS(clone, budget) {
  const rawBlocks = []

  // External stylesheets
  for (const link of Array.from(clone.querySelectorAll('link[rel="stylesheet"]'))) {
    if (!link.href) {
      continue
    }
    if (!budget.expired()) {
      try {
        rawBlocks.push({ css: await fetchWithFallback(link.href, budget), baseUrl: link.href })
      } catch (e) {
        console.warn(`[replica] Stylesheet failed: ${link.href}`, e.message)
      }
    }
    link.remove()
  }

  // Existing <style> tags (covers Tailwind / Emotion / styled-components output).
  // Relative url() refs in inline CSS resolve against the document base, which a
  // <base href> can move away from location.href — use document.baseURI so SPAs
  // that set a base don't 404 every asset.
  for (const tag of Array.from(clone.querySelectorAll('style'))) {
    rawBlocks.push({ css: tag.textContent, baseUrl: document.baseURI || location.href })
    tag.remove()
  }

  // Process url() references (fonts, background images) inside every block
  const processedBlocks = await Promise.all(
    rawBlocks.map(({ css, baseUrl }) => processUrlRefs(css, baseUrl, budget)),
  )

  // Extract ::before / ::after from the live DOM (not present on the clone)
  const pseudoCSS = extractPseudoElements()

  const style = document.createElement('style')
  style.id = 'replica-captured-styles'
  style.textContent = processedBlocks.join('\n\n') + '\n\n' + pseudoCSS
  clone.querySelector('head')?.prepend(style)
}

async function processUrlRefs(css, baseUrl, budget) {
  const URL_REGEX = /url\(['"]?([^'")]+)['"]?\)/g
  const hits = []
  let match
  while ((match = URL_REGEX.exec(css)) !== null) {
    const raw = match[1].trim()
    if (raw.startsWith('data:')) continue
    // Same-document fragment references (SVG paint refs such as url(#gradient),
    // which apps may emit percent-encoded as %23…). These resolve against IDs in
    // the captured DOM, not network assets — leave them untouched so the paint
    // still works, and never fetch them (that just yields 404 noise).
    if (raw.startsWith('#') || raw.startsWith('%23')) continue
    try {
      // Drop any trailing fragment (e.g. font.woff2#iefix) before fetching the
      // real asset; the fragment is meaningless to the network request.
      const resolved = new URL(raw, baseUrl)
      resolved.hash = ''
      hits.push({ original: match[0], url: resolved.href })
    } catch {
      /* skip unparseable url() */
    }
  }

  // Resolve each ref through the deduped, budget-bounded pool, collecting the
  // replacements before applying them (a blown budget yields null → leave as-is).
  const replacements = []
  let failures = 0
  await pooled(hits, CONCURRENCY, async ({ original, url }) => {
    const dataUri = await inlineAsset(url, budget)
    if (dataUri) replacements.push([original, `url('${dataUri}')`])
    else failures++
  })
  for (const [original, next] of replacements) css = css.replace(original, next)

  // Summarise misses once instead of one warning per ref. This is expected,
  // non-fatal noise: many themes reference fonts/images that 404 or are
  // CORS-blocked (the live site falls back to a system font too), so log at
  // `debug` level — `warn`/`error` get collected into Chrome's extension Errors
  // panel, where a routine font miss reads like a real failure.
  if (failures) {
    console.debug(`[replica] ${failures} url() asset(s) could not be inlined`)
  }
  return css
}

function extractPseudoElements() {
  const rules = []
  let n = 0
  const all = document.querySelectorAll('*')
  // Performance guard: on large pages only scan classed / ID'd elements.
  const targets = all.length > 500 ? document.querySelectorAll(':is([class], [id])') : all

  targets.forEach((el) => {
    for (const pseudo of ['::before', '::after']) {
      const cs = getComputedStyle(el, pseudo)
      if (!cs.content || cs.content === 'none' || cs.content === '""') continue
      const id = `r-${n++}`
      el.setAttribute('data-replica-id', id)
      const props = [
        'content', 'display', 'position', 'width', 'height', 'background',
        'background-color', 'color', 'font-size', 'font-family', 'font-weight',
        'border', 'padding', 'margin', 'top', 'right', 'bottom', 'left',
        'transform', 'opacity', 'z-index',
      ]
      const decl = props
        .map((p) => `${p}: ${cs.getPropertyValue(p)}`)
        .filter((d) => !d.endsWith(': '))
        .join('; ')
      rules.push(`[data-replica-id="${id}"]${pseudo} { ${decl} }`)
    }
  })
  return rules.join('\n')
}
