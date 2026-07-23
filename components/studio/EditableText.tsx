'use client'

import { useLayoutEffect, useRef } from 'react'

/**
 * Inline, in-place text editor used when a card is rendered in the editor's
 * "editable" preview mode. It is transparent and borderless and inherits the
 * surrounding typography (font, size, weight, color) so the text you type looks
 * exactly like the rendered card — the whole point of WYSIWYG editing.
 *
 * Native <input>/<textarea> are used (rather than contentEditable) so the value
 * stays fully controlled with no cursor-jump quirks. Pointer events are stopped
 * so clicking to edit never starts a canvas draw/select/deselect.
 */
export default function EditableText({
  value,
  onChange,
  placeholder,
  multiline,
  className,
  ariaLabel,
  fullWidth = true,
  style,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  multiline?: boolean
  className?: string
  ariaLabel?: string
  /** Stretch to the container width (default). Set false for inline pills (e.g. a CTA). */
  fullWidth?: boolean
  /** Extra inline styles (text formatting) — merged last so they win over the className. */
  style?: React.CSSProperties
}) {
  const taRef = useRef<HTMLTextAreaElement>(null)

  // Auto-grow the textarea to fit its content so the body never scrolls/clips.
  useLayoutEffect(() => {
    const el = taRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value, multiline])

  const stop = (e: React.SyntheticEvent) => e.stopPropagation()

  const shared = {
    value,
    placeholder,
    'aria-label': ariaLabel,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
    onMouseDown: stop,
    onClick: stop,
    className,
    // Inherit only the font family + color/alignment; font size/weight/line-height
    // come from the className so they can match the card's static markup exactly.
    // (A `font` shorthand here would override those classes — inline styles win.)
    size: fullWidth ? undefined : Math.max(value.length, placeholder?.length ?? 0, 4),
    style: {
      width: fullWidth ? '100%' : 'auto',
      background: 'transparent',
      border: 'none',
      outline: 'none',
      padding: 0,
      margin: 0,
      fontFamily: 'inherit',
      color: 'inherit',
      textAlign: 'inherit' as const,
      resize: 'none' as const,
      ...style,
    },
  }

  if (multiline) {
    return <textarea ref={taRef} rows={1} {...shared} />
  }
  return <input type="text" {...shared} />
}
