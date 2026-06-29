// Client-side helpers for the Sandbox editor: compute stable selectors that match
// the injected runtime's `cssPath`, build the editor-only cue stylesheet (outlines +
// hover tooltips), and mutate a captured screen's HTML (delete / blur) for save.
//
// Delete physically removes the element from the stored HTML; blur tags it with
// `data-sbx-blur` + a baked rule. Both are baked into the file (the player renders
// the saved HTML), so sensitive content is actually gone/obscured in the source —
// not just hidden by a runtime override a viewer could toggle off.

const BLUR_ATTR = 'data-sbx-blur'
const BLUR_STYLE_ID = 'sbx-blur-style'
const CUE_MARK = 'data-sbx-cue'

/** Stable-ish CSS selector for an element — mirrors sandbox-runtime.js `cssPath`. */
export function cssPath(el: Element | null): string {
  if (!el || el.nodeType !== 1) return ''
  const doc = el.ownerDocument
  if (el.id && doc && doc.querySelectorAll('#' + cssEscape(el.id)).length === 1) {
    return '#' + cssEscape(el.id)
  }
  const parts: string[] = []
  let node: Element | null = el
  const root = doc ? doc.documentElement : null
  while (node && node.nodeType === 1 && node !== root) {
    let tag = node.nodeName.toLowerCase()
    const parent: Element | null = node.parentElement
    if (!parent) {
      parts.unshift(tag)
      break
    }
    const current = node
    const sibs = Array.from(parent.children).filter((c) => c.nodeName === current.nodeName)
    if (sibs.length > 1) tag += `:nth-of-type(${sibs.indexOf(current) + 1})`
    parts.unshift(tag)
    node = parent
  }
  return parts.join(' > ')
}

function cssEscape(s: string): string {
  return String(s).replace(/[^a-zA-Z0-9_-]/g, '\\$&')
}

function cssString(s: string): string {
  return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ') + '"'
}

/**
 * Editor-only cue stylesheet (injected into the DISPLAY copy, never saved):
 *   - wired interactions: orange outline + a `:hover::after` tooltip with the target
 *   - text edits: dashed indigo outline
 *   - current selection (delete/blur target): solid blue outline + tint
 */
export function buildCueStyle(opts: {
  wired: { selector: string; label: string }[]
  edited: string[]
  selection?: string | null
}): string {
  let css = ''
  for (const w of opts.wired) {
    if (!w.selector) continue
    css += `${w.selector}{outline:2px solid #FA7A05 !important;outline-offset:1px !important;}\n`
    css += `${w.selector}:hover{position:relative !important;}\n`
    css += `${w.selector}:hover::after{content:${cssString('↗ ' + w.label)};position:absolute !important;left:0;top:100%;z-index:2147483647;background:#14213D;color:#fff;font:600 11px system-ui,sans-serif;padding:3px 7px;border-radius:5px;white-space:nowrap;pointer-events:none;box-shadow:0 6px 16px rgba(0,0,0,.25);}\n`
  }
  for (const sel of opts.edited) {
    if (sel) css += `${sel}{outline:1px dashed #6366f1 !important;outline-offset:1px !important;}\n`
  }
  if (opts.selection) {
    css += `${opts.selection}{outline:2px solid #2563eb !important;outline-offset:1px !important;background:rgba(37,99,235,.08) !important;}\n`
  }
  return `<style ${CUE_MARK}="1">${css}</style>`
}

/** Insert a tag just before </body> (or append) — cheap, no DOM parse. */
export function injectBeforeBodyEnd(html: string, tag: string): string {
  const i = html.toLowerCase().lastIndexOf('</body>')
  if (i === -1) return html + tag
  return html.slice(0, i) + tag + html.slice(i)
}

export function parseHtml(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html')
}

export function serializeDoc(doc: Document): string {
  return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML
}

/** Remove the element matching `selector` from the document (permanent). */
export function applyDelete(doc: Document, selector: string): boolean {
  try {
    const el = doc.querySelector(selector)
    if (!el) return false
    el.remove()
    return true
  } catch {
    return false
  }
}

function ensureBlurStyle(doc: Document) {
  if (doc.getElementById(BLUR_STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = BLUR_STYLE_ID
  style.textContent = `[${BLUR_ATTR}]{filter:blur(8px) !important;}`
  ;(doc.head || doc.documentElement).appendChild(style)
}

export function applyBlur(doc: Document, selector: string, on: boolean): boolean {
  try {
    const el = doc.querySelector(selector)
    if (!el) return false
    if (on) {
      el.setAttribute(BLUR_ATTR, '')
      ensureBlurStyle(doc)
    } else {
      el.removeAttribute(BLUR_ATTR)
    }
    return true
  } catch {
    return false
  }
}

/** Selectors currently blurred in a document (so the editor can show / toggle them). */
export function blurredSelectors(doc: Document): string[] {
  return Array.from(doc.querySelectorAll(`[${BLUR_ATTR}]`)).map((el) => cssPath(el))
}

/** Parent selector of `selector` (for "expand to parent" section selection), or null. */
export function parentSelector(doc: Document, selector: string): string | null {
  try {
    const el = doc.querySelector(selector)
    const parent = el?.parentElement
    if (!parent || parent === doc.documentElement || parent.nodeName === 'BODY') return null
    return cssPath(parent)
  } catch {
    return null
  }
}

/** A short human description of the selected element (tag + size + text snippet). */
export function describeElement(doc: Document, selector: string): string {
  try {
    const el = doc.querySelector(selector)
    if (!el) return selector
    const tag = el.nodeName.toLowerCase()
    const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)
    return text ? `${tag} · "${text}${text.length >= 40 ? '…' : ''}"` : tag
  } catch {
    return selector
  }
}
