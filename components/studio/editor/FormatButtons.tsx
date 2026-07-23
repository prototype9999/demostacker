'use client'

import { useTranslation } from 'react-i18next'

export type TextAlign = 'left' | 'center' | 'right'

const ALIGN_NEXT: Record<TextAlign, TextAlign> = { left: 'center', center: 'right', right: 'left' }
const ALIGN_KEY: Record<TextAlign, string> = {
  left: 'fmt.alignLeft',
  center: 'fmt.alignCenter',
  right: 'fmt.alignRight',
}

/** Kept local (not hub-icons) so the row stays reusable outside the hub editor. */
function alignIcon(a: TextAlign, size = 14) {
  const mid = a === 'left' ? 'M4 12h10' : a === 'center' ? 'M7 12h10' : 'M10 12h10'
  const bot = a === 'left' ? 'M4 18h13' : a === 'center' ? 'M5.5 18h13' : 'M7 18h13'
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <path d="M4 6h16" />
      <path d={mid} />
      <path d={bot} />
    </svg>
  )
}

/**
 * The shared core of the floating text-format toolbars: bold / italic /
 * underline, font-size steps, and a single cycling alignment button (one
 * button instead of three keeps the bar narrow enough for tight slots and the
 * 390px mobile frame). Hosts supply the container (`.etool` in the hub editor,
 * `.dstool` in the demo editor) and decide what each action mutates —
 * whole-element flags, selection execCommand, or demo TextFormat patches.
 */
export default function FormatButtons({
  bold,
  italic,
  underline,
  align,
  defaultAlign = 'left',
  showAlign,
  onBold,
  onItalic,
  onUnderline,
  onSize,
  onAlign,
}: {
  bold?: boolean
  italic?: boolean
  underline?: boolean
  align?: TextAlign
  /** Where the text sits with no explicit align (slots centered by CSS). */
  defaultAlign?: TextAlign
  showAlign?: boolean
  onBold: () => void
  onItalic: () => void
  onUnderline: () => void
  onSize: (dir: 1 | -1) => void
  onAlign?: (next: TextAlign) => void
}) {
  const { t } = useTranslation()
  const cur = align ?? defaultAlign
  const next = ALIGN_NEXT[cur]
  return (
    <>
      <button className={bold ? 'on' : ''} title={t('fmt.bold')} onClick={onBold}>B</button>
      <button className={italic ? 'on' : ''} style={{ fontStyle: 'italic' }} title={t('fmt.italic')} onClick={onItalic}>I</button>
      <button className={underline ? 'on' : ''} style={{ textDecoration: 'underline' }} title={t('fmt.underline')} onClick={onUnderline}>U</button>
      <span className="dv" />
      <button title={t('fmt.smaller')} onClick={() => onSize(-1)}>A−</button>
      <button title={t('fmt.larger')} onClick={() => onSize(1)}>A+</button>
      {showAlign && onAlign && (
        <>
          <span className="dv" />
          <button title={t(ALIGN_KEY[next])} onClick={() => onAlign(next)}>
            {alignIcon(cur)}
          </button>
        </>
      )}
    </>
  )
}
