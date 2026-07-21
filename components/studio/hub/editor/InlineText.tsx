'use client'

import { createElement, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { HubPage } from '@/lib/studio/hub-types'
import { CTA_SLOTS, DELETABLE_SLOTS, resolveSlot } from '../hub-theme'
import InlineToolbar from './InlineToolbar'

export interface InlineEditingApi {
  sel: string | null
  select: (slot: string | null) => void
  page: HubPage
  commitText: (slot: string, text: string) => void
  toggleFlag: (slot: string, flag: 'bold' | 'italic' | 'underline') => void
  stepSize: (slot: string, dir: 1 | -1) => void
  setHref: (slot: string, href: string) => void
  hideSlot: (slot: string) => void
  /** CTA link menu — the creator's sanitized "Meet me" URL, when set. */
  calendarUrl?: string | null
  /** Brand toggle: offer the calendar option in the CTA link menu. */
  calendarEnabled?: boolean
  /** Open the library-asset picker for a CTA slot's link target. */
  pickAsset?: (slot: string) => void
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
  page,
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
  /** The resolved page (overrides + stats). Read in every mode so saved edits
   *  render outside the editor too — `editing` is null in preview/share. */
  page: HubPage | null | undefined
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
  const resolved = resolveSlot(page, slot, fallback)
  const merged: CSSProperties = { ...style, ...resolved.style }
  const ref = useRef<HTMLElement | null>(null)
  const anchorRef = useRef<HTMLElement | null>(null)
  const selected = editing?.sel === slot
  const [flipBelow, setFlipBelow] = useState(false)
  const [flipRight, setFlipRight] = useState(false)

  // Sync DOM text whenever we are not actively being typed into.
  useEffect(() => {
    const el = ref.current
    if (el && document.activeElement !== el) el.textContent = resolved.text
  })

  // The toolbar sits above the slot, left-aligned, by default. Near an edge of
  // the device frame it would be clipped by the frame's overflow (and, at the
  // top, slide under the sticky editor chrome), so flip it below / right-align
  // it there. The right-edge case is the top-right "Book a call" nav button.
  useLayoutEffect(() => {
    if (!selected) return
    const anchor = anchorRef.current
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    const frame = anchor.closest('.frame')
    const frameRect = frame?.getBoundingClientRect()
    const nearFrameTop = frameRect ? rect.top - frameRect.top < 56 : false
    const nearViewportTop = rect.top < 120
    setFlipBelow(nearFrameTop || nearViewportTop)
    // Left-anchored toolbar is ~240px wide; right-align when it would overrun
    // the frame's right edge.
    setFlipRight(!!frameRect && frameRect.right - rect.left < 240)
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
      // Native <button> treats Space as an activation key, so it never
      // reaches the contentEditable text — insert it ourselves.
      if (e.key === ' ' && as === 'button') {
        e.preventDefault()
        document.execCommand('insertText', false, ' ')
      }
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
        right={flipRight}
        override={page?.overrides?.[slot]}
        showLink={CTA_SLOTS.has(slot)}
        calendarUrl={editing.calendarUrl}
        calendarEnabled={editing.calendarEnabled}
        onPickAsset={editing.pickAsset ? () => editing.pickAsset?.(slot) : undefined}
        onFlag={(flag) => editing.toggleFlag(slot, flag)}
        onSize={(dir) => editing.stepSize(slot, dir)}
        onHref={(href) => editing.setHref(slot, href)}
        onDelete={DELETABLE_SLOTS.has(slot) ? () => editing.hideSlot(slot) : undefined}
      />
    ) : null,
    element,
  )
}
