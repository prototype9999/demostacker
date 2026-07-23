'use client'

import { useEffect, useRef, useState } from 'react'
import type { HubPage } from '@/lib/studio/hub-types'
import { resolveSlot } from '../hub-theme'
import { normalizeRichUrl, renderableRichHtml, sanitizeRichHtml } from './rich-text'
import { useToolbarFlip } from './use-toolbar-flip'
import InlineToolbar, { type RichActiveState, type RichCmd } from './InlineToolbar'
import type { InlineEditingApi } from './InlineText'

/**
 * A click-to-edit RICH text slot (Q&A answer bodies): selection-level
 * bold/italic/underline, bullet/numbered lists and http(s) links, stored as
 * sanitized HTML in the entry itself — the value flows through `commit`,
 * mirroring InlineText's commitOverride path; override.text is never read.
 * Uncontrolled while editable: React renders the element with NO children on
 * editing surfaces; HTML is written imperatively so execCommand mutations and
 * the caret survive re-renders. Every string that reaches innerHTML or the
 * committed value passes through the rich-text sanitizer.
 */
export default function RichInlineText({
  slot,
  value,
  page,
  editing,
  className,
  commit,
}: {
  slot: string
  /** The stored answer (entry.a) — legacy plain text or sanitized HTML. */
  value: string
  /** Legacy whole-slot flags (bold/sizeDelta…) still style the container. */
  page: HubPage | null | undefined
  editing: InlineEditingApi | null
  className?: string
  commit?: (html: string) => void
}) {
  const resolved = resolveSlot(page, slot, value) // style only; text ignored
  const ref = useRef<HTMLDivElement | null>(null)
  const anchorRef = useRef<HTMLDivElement | null>(null)
  const savedRange = useRef<Range | null>(null)
  const selected = editing?.sel === slot
  const { flipBelow, flipRight } = useToolbarFlip(anchorRef, selected)
  const [active, setActive] = useState<RichActiveState>({})

  // Sync DOM whenever focus is fully outside this slot's anchor (editable OR
  // its toolbar/popover). Guarding on the whole anchor — not just the editable
  // like InlineText — keeps the saved link-Range's nodes alive while the link
  // popover input has focus.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (anchorRef.current?.contains(document.activeElement)) return
    const html = renderableRichHtml(value)
    if (el.innerHTML !== html) el.innerHTML = html
  })

  // Toolbar active states follow the live selection while editing.
  useEffect(() => {
    if (!selected) return
    const update = () => {
      const el = ref.current
      if (!el || document.activeElement !== el) return
      const node = window.getSelection()?.anchorNode
      const holder = node && (node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement)
      setActive({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        ul: document.queryCommandState('insertUnorderedList'),
        ol: document.queryCommandState('insertOrderedList'),
        link: !!(node && el.contains(node) && holder?.closest('a')),
        align: document.queryCommandState('justifyCenter')
          ? 'center'
          : document.queryCommandState('justifyRight')
            ? 'right'
            : 'left',
      })
    }
    document.addEventListener('selectionchange', update)
    return () => document.removeEventListener('selectionchange', update)
  }, [selected])

  if (!editing) {
    return <div className={className} style={resolved.style} dangerouslySetInnerHTML={{ __html: renderableRichHtml(value) }} />
  }

  const exec = (cmd: RichCmd) => {
    ref.current?.focus()
    document.execCommand(cmd)
  }

  const applyLink = (url: string | null) => {
    const el = ref.current
    if (!el) return
    el.focus()
    const sel = window.getSelection()
    if (savedRange.current && el.contains(savedRange.current.commonAncestorContainer)) {
      sel?.removeAllRanges()
      sel?.addRange(savedRange.current)
    }
    if (url === null) {
      document.execCommand('unlink')
      return
    }
    const norm = normalizeRichUrl(url)
    if (!norm || sel?.isCollapsed) return
    // target/rel are stamped by the sanitizer on commit — the live DOM doesn't need them.
    document.execCommand('createLink', false, norm)
  }

  const commitNow = () => {
    const cur = sanitizeRichHtml(ref.current?.innerHTML ?? '')
    // Compare sanitized-vs-renderable: formatting-only edits differ and DO
    // commit, while browser DOM noise on an untouched slot does not.
    if (cur === renderableRichHtml(value)) return
    if (commit) commit(cur)
    else editing.commitText(slot, cur)
  }

  return (
    <div ref={anchorRef} className="eanchor">
      {selected && (
        <InlineToolbar
          rich
          below={flipBelow}
          right={flipRight}
          override={page?.overrides?.[slot]}
          showLink
          active={active}
          calendarUrl={editing.calendarUrl}
          onExec={exec}
          onLinkOpen={() => {
            const sel = window.getSelection()
            savedRange.current = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null
          }}
          onLink={applyLink}
          onSize={(dir) => editing.stepSize(slot, dir)}
        />
      )}
      <div
        ref={ref}
        className={`${className ?? ''} edt ${selected ? 'sel' : ''}`.trim()}
        style={resolved.style}
        contentEditable={selected}
        suppressContentEditableWarning
        spellCheck={false}
        onClick={(e) => {
          e.stopPropagation()
          e.preventDefault() // also stops <a> navigation before the slot is selected
          if (!selected) editing.select(slot)
        }}
        onFocus={() => {
          // <b>/<i>/<u> instead of style spans — the sanitizer strips unknown
          // spans, so styleWithCSS output would silently lose formatting.
          document.execCommand('styleWithCSS', false, 'false')
          document.execCommand('defaultParagraphSeparator', false, 'p')
        }}
        onPaste={(e) => {
          e.preventDefault()
          const html = e.clipboardData.getData('text/html')
          if (html) document.execCommand('insertHTML', false, sanitizeRichHtml(html))
          else document.execCommand('insertText', false, e.clipboardData.getData('text/plain'))
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') (e.target as HTMLElement).blur()
        }}
        onBlur={(e) => {
          // Focus moving into our own toolbar/popover is not a commit boundary.
          if (anchorRef.current?.contains(e.relatedTarget as Node | null)) return
          commitNow()
        }}
      />
    </div>
  )
}
