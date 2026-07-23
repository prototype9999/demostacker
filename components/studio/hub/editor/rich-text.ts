// Rich-text model for Q&A answer bodies. Stored values are either legacy plain
// text or sanitizer-normalized HTML restricted to: p, br, ul, ol, li, b/strong,
// i/em, u, and http(s) <a> — plus an enum-checked text-align (center|right) on
// block tags, the output of the toolbar's justify commands. sanitizeRichHtml is
// the ONLY producer of HTML that reaches innerHTML / dangerouslySetInnerHTML
// anywhere in the feature — it runs at commit time AND again at every render,
// so stored or snapshot content that predates (or bypasses) the editor can
// never inject markup.

const RICH_TAGS = new Set(['P', 'BR', 'UL', 'OL', 'LI', 'B', 'STRONG', 'I', 'EM', 'U', 'A'])
const INLINE_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'A', 'BR'])
/** Executable / foreign / metadata content is dropped wholesale (children too):
 *  unwrapping a <script> would leak its code as visible text, and foreign
 *  namespaces (svg/math) host mXSS re-entry tricks. */
const DROP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'TEMPLATE', 'IFRAME', 'FRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH',
  'HEAD', 'META', 'LINK', 'BASE', 'TITLE', 'NOSCRIPT', 'FORM', 'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON',
])

/** Same policy as DemoPlayer's normalizeCtaUrl (trim, default https://, allow
 *  only http/https). Local copy on purpose: importing from the player would
 *  pull that whole chunk into the hub editor and share bundles for 10 lines. */
export function normalizeRichUrl(raw: string | undefined): string | null {
  const s = raw?.trim()
  if (!s) return null
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`
  try {
    const u = new URL(candidate)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null
  } catch {
    return null
  }
}

export function sanitizeRichHtml(html: string): string {
  // The branded canvas only renders hub content client-side (snapshots arrive
  // via fetch), but next export evaluates modules on the server — stay inert.
  if (typeof document === 'undefined' || !html) return ''
  const tpl = document.createElement('template')
  tpl.innerHTML = html // template content parses inert: no script exec, no resource fetch
  const out = document.createElement('div')
  rebuildChildren(tpl.content, out, false)
  hoistBlocksOutOfParagraphs(out)
  normalizeLists(out)
  wrapTopLevelInlineRuns(out)
  trimEmptyEdges(out)
  return out.childNodes.length ? out.innerHTML : ''
}

/** Recursive rebuild into fresh nodes — nothing from the parsed input survives
 *  except tag identity (whitelisted), text data, and a validated href. */
function rebuildChildren(src: Node, dst: HTMLElement, inList: boolean) {
  src.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) {
      dst.appendChild(document.createTextNode(n.nodeValue ?? ''))
      return
    }
    if (n.nodeType !== Node.ELEMENT_NODE) return // comments / CDATA / PIs dropped
    const el = n as Element
    let tag = el.tagName
    if (DROP_TAGS.has(tag)) return
    if (tag === 'DIV') tag = 'P' // browser paragraph separator → semantic <p>
    if (tag === 'LI' && !inList) tag = 'P' // stray li outside any list
    if (!RICH_TAGS.has(tag)) {
      rebuildChildren(el, dst, inList) // unwrap unknown element, keep children
      return
    }
    if (tag === 'A') {
      const href = normalizeRichUrl(el.getAttribute('href') ?? '')
      if (!href) {
        rebuildChildren(el, dst, inList) // javascript:/data:/empty → unwrap
        return
      }
      const a = document.createElement('a')
      a.setAttribute('href', href)
      a.setAttribute('target', '_blank')
      a.setAttribute('rel', 'noopener noreferrer')
      rebuildChildren(el, a, inList)
      if (a.textContent?.trim()) dst.appendChild(a)
      else rebuildChildren(a, dst, inList) // empty anchors are noise
      return
    }
    const fresh = document.createElement(tag.toLowerCase()) // fresh node → zero attributes survive
    // Preserve block alignment (justifyLeft/Center/Right output) through the
    // rebuild: only the two non-default values, strictly enum-checked, written
    // back via the CSSOM property — raw attribute text never survives. `tag`
    // is the rebased tag, so DIV→P conversions keep their alignment too.
    if (tag === 'P' || tag === 'LI' || tag === 'UL' || tag === 'OL') {
      const a = (((el as HTMLElement).style?.textAlign || el.getAttribute('align')) ?? '').trim().toLowerCase()
      if (a === 'center' || a === 'right') fresh.style.textAlign = a
    }
    rebuildChildren(el, fresh, tag === 'UL' || tag === 'OL' ? true : tag === 'LI' ? false : inList)
    dst.appendChild(fresh)
  })
}

/**
 * A <p> may only contain inline content, but Chromium's insertUnorderedList
 * leaves the new <ul> nested inside the paragraph it converted. Serializing
 * that and re-parsing later auto-closes the <p> and litters empty paragraphs,
 * so split each offending <p> around its block children. Loop until stable —
 * hoisted parts can themselves contain nested blocks.
 */
function hoistBlocksOutOfParagraphs(root: HTMLElement) {
  const isBlock = (n: Node) => n.nodeType === Node.ELEMENT_NODE && ['P', 'UL', 'OL'].includes((n as Element).tagName)
  for (let pass = 0; pass < 5; pass++) {
    const offender = Array.from(root.querySelectorAll('p')).find((p) => Array.from(p.childNodes).some(isBlock))
    if (!offender) return
    const parent = offender.parentNode!
    const parts: Node[] = []
    let current = document.createElement('p')
    Array.from(offender.childNodes).forEach((n) => {
      if (isBlock(n)) {
        if (current.childNodes.length) parts.push(current)
        parts.push(n)
        current = document.createElement('p')
      } else {
        current.appendChild(n)
      }
    })
    if (current.childNodes.length) parts.push(current)
    parts.forEach((part) => {
      if (part.nodeType === Node.ELEMENT_NODE && (part as Element).tagName === 'P' && !(part.textContent ?? '').trim()) return
      parent.insertBefore(part, offender)
    })
    parent.removeChild(offender)
  }
}

/** ul/ol may only contain li (malformed stored HTML, cross-browser exec quirks);
 *  empty li ("<li><br></li>" editing residue) is dropped. */
function normalizeLists(root: HTMLElement) {
  root.querySelectorAll('ul,ol').forEach((list) => {
    Array.from(list.childNodes).forEach((n) => {
      if (n.nodeType === Node.ELEMENT_NODE && (n as Element).tagName === 'LI') {
        if (!(n.textContent ?? '').trim()) list.removeChild(n)
        return
      }
      if (n.nodeType === Node.TEXT_NODE && !n.nodeValue?.trim()) {
        list.removeChild(n)
        return
      }
      const li = document.createElement('li')
      list.replaceChild(li, n)
      li.appendChild(n)
    })
    if (!list.childNodes.length) list.parentNode?.removeChild(list)
  })
}

/** Stray top-level text/inline runs (e.g. Firefox br-mode output) → <p>. */
function wrapTopLevelInlineRuns(out: HTMLElement) {
  let run: Node[] = []
  const flush = (before: Node | null) => {
    if (run.length && run.some((n) => (n.textContent ?? '').trim() || (n as Element).tagName === 'BR')) {
      const p = document.createElement('p')
      out.insertBefore(p, before)
      run.forEach((n) => p.appendChild(n))
    } else {
      run.forEach((n) => out.removeChild(n))
    }
    run = []
  }
  Array.from(out.childNodes).forEach((n) => {
    const inline = n.nodeType === Node.TEXT_NODE || INLINE_TAGS.has((n as Element).tagName)
    if (inline) run.push(n)
    else flush(n)
  })
  flush(null)
}

/** Editing leaves empty <p><br></p> residue at the edges — trim both ends. */
function trimEmptyEdges(out: HTMLElement) {
  const isEmpty = (n: Node) =>
    (n.nodeType === Node.ELEMENT_NODE && (n as Element).tagName === 'P' && !(n.textContent ?? '').trim()) ||
    (n.nodeType === Node.TEXT_NODE && !n.nodeValue?.trim())
  while (out.lastChild && isEmpty(out.lastChild)) out.removeChild(out.lastChild)
  while (out.firstChild && isEmpty(out.firstChild)) out.removeChild(out.firstChild)
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Legacy plain answers (innerText commits): blank-line gaps → paragraphs,
 *  single newlines → <br>. */
export function plainToRichHtml(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  return trimmed
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, '<br>')}</p>`)
    .join('')
}

/** Rich commits always start with a block tag (the sanitizer guarantees it),
 *  so this never misfires on plain text containing '<' (e.g. "press <Enter>"). */
export function isRichHtml(value: string): boolean {
  return /^\s*<(p|ul|ol)[\s>]/i.test(value)
}

/** Single entry point for render + editor sync. Sanitizes BOTH branches —
 *  stored HTML is re-sanitized at render (defense in depth vs old/tampered
 *  snapshots), and plainToRichHtml output passes through unchanged. */
export function renderableRichHtml(value: string): string {
  return sanitizeRichHtml(isRichHtml(value) ? value : plainToRichHtml(value))
}
