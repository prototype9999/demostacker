'use client'

import { createElement, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { HubPage } from '@/lib/studio/hub-types'
import { CTA_SLOTS, resolveSlot } from '../hub-theme'
import InlineToolbar from './InlineToolbar'

export interface InlineEditingApi {
  sel: string | null
  select: (slot: string | null) => void
  page: HubPage
  commitText: (slot: string, text: string) => void
  toggleFlag: (slot: string, flag: 'bold' | 'italic' | 'underline') => void
  stepSize: (slot: string, dir: 1 | -1) => void
  setHref: (slot: string, href: string) => void
}

/**
 * A click-to-edit text slot on the collection canvas. Selected slots become
 * contentEditable — uncontrolled while editing (text is written to the DOM
 * imperatively, never re-rendered mid-edit, so the caret survives). Blur
 * commits the plain text into page.overrides[slot].
 */
export default function InlineText({
  slot,
  fallback,
  editing,
  as = 'span',
  className,
  style,
  block,
  singleLine = true,
  commitOverride,
}: {
  slot: string
  fallback: string
  editing: InlineEditingApi | null
  as?: string
  className?: string
  style?: CSSProperties
  /** Wrap in a block anchor (headings/paragraphs) vs inline (spans/buttons). */
  block?: boolean
  singleLine?: boolean
  /** Route the committed text somewhere other than page.overrides (item fields). */
  commitOverride?: (text: string) => void
}) {
  const resolved = resolveSlot(editing?.page, slot, fallback)
  const merged: CSSProperties = { ...style, ...resolved.style }
  const ref = useRef<HTMLElement | null>(null)
  const anchorRef = useRef<HTMLElement | null>(null)
  const selected = editing?.sel === slot
  const [flipBelow, setFlipBelow] = useState(false)

  // Sync DOM text whenever we are not actively being typed into.
  useEffect(() => {
    const el = ref.current
    if (el && document.activeElement !== el) el.textContent = resolved.text
  })

  // The toolbar sits above the slot by default; near the top of the device
  // frame it would be clipped by the frame's overflow (and slide under the
  // sticky editor chrome), so flip it below the element there.
  useLayoutEffect(() => {
    if (!selected) return
    const anchor = anchorRef.current
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    const frame = anchor.closest('.frame')
    const nearFrameTop = frame ? rect.top - frame.getBoundingClientRect().top < 56 : false
    const nearViewportTop = rect.top < 120
    setFlipBelow(nearFrameTop || nearViewportTop)
  }, [selected])

  if (!editing) {
    return createElement(as, { className, style: merged }, resolved.text)
  }

  const element = createElement(as, {
    ref,
    className: `${className ?? ''} edt ${selected ? 'sel' : ''}`.trim(),
    style: merged,
    contentEditable: selected,
    suppressContentEditableWarning: true,
    spellCheck: false,
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation()
      e.preventDefault()
      if (!selected) editing.select(slot)
    },
    onPaste: (e: React.ClipboardEvent) => {
      e.preventDefault()
      const text = e.clipboardData.getData('text/plain')
      document.execCommand('insertText', false, singleLine ? text.replace(/\s*\n+\s*/g, ' ') : text)
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (singleLine && e.key === 'Enter') {
        e.preventDefault()
        ;(e.target as HTMLElement).blur()
      }
      if (e.key === 'Escape') (e.target as HTMLElement).blur()
    },
    onBlur: () => {
      const text = (ref.current?.innerText ?? '').trim()
      if (text === resolved.text.trim()) return
      if (commitOverride) commitOverride(text)
      else editing.commitText(slot, text)
    },
  })

  return createElement(
    block ? 'div' : 'span',
    { ref: anchorRef, className: 'eanchor', style: block ? undefined : { display: 'inline-block' } },
    selected ? (
      <InlineToolbar
        below={flipBelow}
        override={editing.page.overrides?.[slot]}
        showLink={CTA_SLOTS.has(slot)}
        onFlag={(flag) => editing.toggleFlag(slot, flag)}
        onSize={(dir) => editing.stepSize(slot, dir)}
        onHref={(href) => editing.setHref(slot, href)}
      />
    ) : null,
    element,
  )
}
