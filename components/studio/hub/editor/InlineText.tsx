'use client'

import { createElement, useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import type { HubPage } from '@/lib/studio/hub-types'
import { CTA_SLOTS, DELETABLE_SLOTS, resolveSlot } from '../hub-theme'
import InlineToolbar from './InlineToolbar'
import { useToolbarFlip } from './use-toolbar-flip'

export interface InlineEditingApi {
  sel: string | null
  select: (slot: string | null) => void
  page: HubPage
  commitText: (slot: string, text: string) => void
  toggleFlag: (slot: string, flag: 'bold' | 'italic' | 'underline') => void
  stepSize: (slot: string, dir: 1 | -1) => void
  setAlign: (slot: string, align: 'left' | 'center' | 'right') => void
  setHref: (slot: string, href: string) => void
  /** Set/clear a built-in button action ('question-form'); clears the href. */
  setAction?: (slot: string, action: 'question-form' | null) => void
  hideSlot: (slot: string) => void
  /** CTA link menu — the creator's sanitized "Meet me" URL, when set. */
  calendarUrl?: string | null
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
  showLink,
  defaultAlign,
  commitOverride,
  linkMenu,
  linkActive,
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
  /** Show the toolbar link menu; defaults to CTA_SLOTS membership (dynamic slots like band buttons opt in). */
  showLink?: boolean
  /** The slot's CSS-default alignment, so the align cycle button starts truthful. */
  defaultAlign?: 'left' | 'center' | 'right'
  /** Route the committed text somewhere other than page.overrides (item fields). */
  commitOverride?: (text: string) => void
  /** Replace the toolbar's link popover (booth button destination menu). */
  linkMenu?: (close: () => void) => React.ReactNode
  /** Chain-button "on" state when linkMenu is used. */
  linkActive?: boolean
}) {
  const resolved = resolveSlot(page, slot, fallback)
  const merged: CSSProperties = { ...style, ...resolved.style }
  const ref = useRef<HTMLElement | null>(null)
  const anchorRef = useRef<HTMLElement | null>(null)
  const selected = editing?.sel === slot
  const { flipBelow, flipRight } = useToolbarFlip(anchorRef, selected)

  // Sync DOM text whenever we are not actively being typed into.
  useEffect(() => {
    const el = ref.current
    if (el && document.activeElement !== el) el.textContent = resolved.text
  })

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
        showLink={showLink ?? CTA_SLOTS.has(slot)}
        calendarUrl={editing.calendarUrl}
        onPickAsset={editing.pickAsset ? () => editing.pickAsset?.(slot) : undefined}
        onFlag={(flag) => editing.toggleFlag(slot, flag)}
        onSize={(dir) => editing.stepSize(slot, dir)}
        showAlign={!!block}
        defaultAlign={defaultAlign}
        onAlign={(align) => editing.setAlign(slot, align)}
        onHref={(href) => editing.setHref(slot, href)}
        onAction={editing.setAction ? (action) => editing.setAction?.(slot, action) : undefined}
        onDelete={DELETABLE_SLOTS.has(slot) ? () => editing.hideSlot(slot) : undefined}
        linkMenu={linkMenu}
        linkActive={linkActive}
      />
    ) : null,
    element,
  )
}
