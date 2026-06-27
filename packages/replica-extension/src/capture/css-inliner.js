// The most involved capture module: modern apps load CSS from many sources, all
// of which must be inlined before serialisation or the captured screen renders
// broken. Handles external stylesheets, in-DOM <style> blocks (including
// CSS-in-JS injected at runtime), url() refs (fonts/images), and ::before/
// ::after pseudo-elements (extracted from the live DOM via getComputedStyle).

import { fetchWithFallback, urlToDataUri } from './net.js'

export async function inlineAllCSS(clone) {
  const rawBlocks = []

  // External stylesheets
  for (const link of Array.from(clone.querySelectorAll('link[rel="stylesheet"]'))) {
    if (!link.href) continue
    try {
      rawBlocks.push({ css: await fetchWithFallback(link.href), baseUrl: link.href })
    } catch (e) {
      console.warn(`[replica] Stylesheet failed: ${link.href}`, e.message)
    }
    link.remove()
  }

  // Existing <style> tags (covers Tailwind / Emotion / styled-components output)
  for (const tag of Array.from(clone.querySelectorAll('style'))) {
    rawBlocks.push({ css: tag.textContent, baseUrl: location.href })
    tag.remove()
  }

  // Process url() references (fonts, background images) inside every block
  const processedBlocks = await Promise.all(
    rawBlocks.map(({ css, baseUrl }) => processUrlRefs(css, baseUrl)),
  )

  // Extract ::before / ::after from the live DOM (not present on the clone)
  const pseudoCSS = extractPseudoElements()

  const style = document.createElement('style')
  style.id = 'replica-captured-styles'
  style.textContent = processedBlocks.join('\n\n') + '\n\n' + pseudoCSS
  clone.querySelector('head')?.prepend(style)
}

async function processUrlRefs(css, baseUrl) {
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
  const failures = []
  for (const { original, url } of hits) {
    try {
      css = css.replace(original, `url('${await urlToDataUri(url)}')`)
    } catch {
      failures.push(url)
    }
  }
  // Summarise misses once instead of one warning per ref. This is expected,
  // non-fatal noise: many themes reference fonts/images that 404 or are
  // CORS-blocked (the live site falls back to a system font too), so log at
  // `debug` level — `warn`/`error` get collected into Chrome's extension Errors
  // panel, where a routine font miss reads like a real failure.
  if (failures.length) {
    console.debug(`[replica] ${failures.length} url() asset(s) could not be inlined`, failures)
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
