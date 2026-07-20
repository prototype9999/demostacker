'use client'

import { useTranslation } from 'react-i18next'
import type { CardPlacement } from '@/lib/studio/types'
import type { CardAlign, CardSide } from '@/lib/studio/placement'
import { EDGE_T } from '@/lib/studio/placement'

const SIDES: CardSide[] = ['top', 'bottom', 'left', 'right']
const ALIGNS: CardAlign[] = ['start', 'center', 'end']

// The mini stage: the rectangle spans 12%..88% × 22%..78% of the box, and the
// dots ride its edges at the shared EDGE_T fractions — the picker is a scale
// model of where the dot/card will sit around the element.
function dotPos(side: CardSide, t: number): React.CSSProperties {
  switch (side) {
    case 'top': return { left: `${12 + 76 * t}%`, top: '10%' }
    case 'bottom': return { left: `${12 + 76 * t}%`, top: '90%' }
    case 'left': return { left: '5%', top: `${22 + 56 * t}%` }
    case 'right': return { left: '95%', top: `${22 + 56 * t}%` }
  }
}

/**
 * 12-dot placement picker: one dot per side × alignment around a miniature of
 * the hotspot region, plus a centre "Auto" chip. `manual` means the card was
 * dragged by hand — nothing highlights and a hint explains how to snap back.
 */
export default function PositionPicker({
  value,
  manual,
  onChange,
}: {
  value: CardPlacement
  manual?: boolean
  onChange: (p: CardPlacement) => void
}) {
  const { t } = useTranslation()
  const sideLabel: Record<CardSide, string> = {
    top: t('studio.posTop'),
    bottom: t('studio.posBottom'),
    left: t('studio.posLeft'),
    right: t('studio.posRight'),
  }
  const alignLabel: Record<CardAlign, string> = {
    start: t('studio.posStart'),
    center: t('studio.posCenter'),
    end: t('studio.posEnd'),
  }
  const autoOn = !manual && value === 'auto'
  return (
    <div>
      <div className="relative h-24">
        <span
          aria-hidden
          className="absolute rounded-lg"
          style={{ left: '12%', right: '12%', top: '22%', bottom: '22%', background: 'var(--surface)', border: '1px solid var(--border)' }}
        />
        {SIDES.flatMap((side) =>
          ALIGNS.map((align) => {
            const p = (align === 'center' ? side : `${side}-${align}`) as CardPlacement
            const on = !manual && value === p
            const label = `${sideLabel[side]} · ${alignLabel[align]}`
            return (
              <button
                key={p}
                onClick={() => onChange(p)}
                aria-label={label}
                title={label}
                aria-pressed={on}
                className="absolute rounded-full"
                style={{
                  ...dotPos(side, EDGE_T[align]),
                  width: 12,
                  height: 12,
                  transform: 'translate(-50%, -50%)',
                  background: on ? 'var(--primary)' : 'var(--border)',
                  boxShadow: on ? '0 0 0 3px var(--primary-soft)' : 'none',
                }}
              />
            )
          }),
        )}
        <button
          onClick={() => onChange('auto')}
          aria-pressed={autoOn}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-full text-[11px] font-semibold"
          style={{
            background: autoOn ? 'var(--primary-soft)' : 'var(--panel)',
            color: autoOn ? 'var(--primary-ink)' : 'var(--text-muted)',
            border: `1px solid ${autoOn ? 'var(--primary-border)' : 'var(--border)'}`,
          }}
        >
          {t('studio.posAuto')}
        </button>
      </div>
      {manual && (
        <p className="text-[11px] mt-1" style={{ color: 'var(--text-dim)' }}>{t('studio.posManualHint')}</p>
      )}
    </div>
  )
}
