import type { CSSProperties } from 'react'
import type { TextFormat } from './types'

/** Font-size step per delta unit (±8%), matching the hub slot editor's scale. */
export const SIZE_STEP = 0.08
export const SIZE_DELTA_MIN = -6
export const SIZE_DELTA_MAX = 6

export const clampSizeDelta = (d: number) =>
  Math.max(SIZE_DELTA_MIN, Math.min(SIZE_DELTA_MAX, d))

/**
 * Inline styles for a demo-text TextFormat. Demo surfaces size text with
 * Tailwind rem classes, so relative `calc(1em*…)` sizing would resolve against
 * the inherited size, not the class — callers pass the class's base px
 * instead. The unitless line-height replaces the class's fixed-px one so the
 * leading scales with the resized text.
 */
export function textFormatStyle(f: TextFormat | undefined, basePx?: number): CSSProperties {
  if (!f) return {}
  const s: CSSProperties = {}
  if (f.bold) s.fontWeight = 700
  if (f.italic) s.fontStyle = 'italic'
  if (f.underline) s.textDecoration = 'underline'
  if (f.sizeDelta) {
    const k = 1 + SIZE_STEP * f.sizeDelta
    s.fontSize = basePx != null ? Math.round(basePx * k) : `calc(1em * ${k})`
    s.lineHeight = 1.35
  }
  if (f.align) s.textAlign = f.align
  return s
}
