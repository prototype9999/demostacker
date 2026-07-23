'use client'

import { useRef, useState } from 'react'
import type { TextFormat } from '@/lib/studio/types'
import { clampSizeDelta, textFormatStyle } from '@/lib/studio/text-format'
import FormatButtons, { type TextAlign } from '@/components/studio/editor/FormatButtons'
import EditableText from './EditableText'

/**
 * EditableText plus the floating text-format toolbar (demo editor). The input
 * stays a fully controlled native field — formatting is whole-element
 * TextFormat flags rendered as inline styles, exactly like the hub's slot
 * flags, so the same text renders identically in the read-only player. The
 * toolbar shows while the field (or the toolbar itself) has focus.
 */
export default function FormattedText({
  value,
  onChange,
  fmt,
  onFmt,
  basePx,
  showAlign = true,
  defaultAlign,
  placeholder,
  ariaLabel,
  multiline,
  className,
  fullWidth = true,
}: {
  value: string
  onChange: (value: string) => void
  fmt?: TextFormat
  onFmt: (patch: Partial<TextFormat>) => void
  /** The px size the surface's Tailwind class resolves to (sizeDelta base). */
  basePx: number
  showAlign?: boolean
  defaultAlign?: TextAlign
  placeholder?: string
  ariaLabel?: string
  multiline?: boolean
  className?: string
  fullWidth?: boolean
}) {
  const wrapRef = useRef<HTMLSpanElement | null>(null)
  const [focused, setFocused] = useState(false)
  const [below, setBelow] = useState(false)

  return (
    <span
      ref={wrapRef}
      style={{ position: 'relative', display: fullWidth ? 'block' : 'inline-block' }}
      onFocus={() => {
        // Flip under the field when the stage top would clip the bar.
        setBelow((wrapRef.current?.getBoundingClientRect().top ?? 999) < 140)
        setFocused(true)
      }}
      onBlur={(e) => {
        if (wrapRef.current?.contains(e.relatedTarget as Node)) return
        setFocused(false)
      }}
    >
      {focused && (
        <div className={`dstool ${below ? 'below' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={(e) => e.stopPropagation()}>
          <FormatButtons
            bold={fmt?.bold}
            italic={fmt?.italic}
            underline={fmt?.underline}
            align={fmt?.align}
            defaultAlign={defaultAlign}
            showAlign={showAlign}
            onBold={() => onFmt({ bold: !fmt?.bold })}
            onItalic={() => onFmt({ italic: !fmt?.italic })}
            onUnderline={() => onFmt({ underline: !fmt?.underline })}
            onSize={(dir) => onFmt({ sizeDelta: clampSizeDelta((fmt?.sizeDelta ?? 0) + dir) })}
            onAlign={(a) => onFmt({ align: a })}
          />
        </div>
      )}
      <EditableText
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        ariaLabel={ariaLabel}
        multiline={multiline}
        className={className}
        fullWidth={fullWidth}
        style={textFormatStyle(fmt, basePx)}
      />
    </span>
  )
}
