'use client'

import { useTranslation } from 'react-i18next'
import type { StepElement } from '@/lib/studio/types'

// The pulsing beacon marker. Lives INSIDE the player's zoom layer so it stays
// pinned to the image pixels as the step zooms.
export function Beacon({ element, onAdvance }: { element: StepElement; onAdvance: () => void }) {
  const clickable = element.clickAdvance
  return (
    <div
      className="absolute rounded-md"
      onClick={clickable ? onAdvance : undefined}
      style={{
        left: `${element.x * 100}%`,
        top: `${element.y * 100}%`,
        width: `${element.w * 100}%`,
        height: `${element.h * 100}%`,
        border: '2px solid #6366F1',
        background: 'rgba(99,102,241,0.12)',
        cursor: clickable ? 'pointer' : 'default',
        animation: 'studio-pulse 2s ease-in-out infinite',
      }}
    >
      {element.label && (
        <span
          className="absolute -top-2 -left-2 px-1.5 py-0.5 rounded text-[10px] font-bold text-white whitespace-nowrap"
          style={{ background: '#6366F1' }}
        >
          {element.label}
        </span>
      )}
      <style jsx>{`
        @keyframes studio-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(99, 102, 241, 0.4); }
          50% { box-shadow: 0 0 0 6px rgba(99, 102, 241, 0); }
        }
      `}</style>
    </div>
  )
}

export type CardSide = 'top' | 'bottom' | 'left' | 'right'

/** Pick the side with the most free room around the anchor (prefer vertical). */
export function cardSide(ax: number, ay: number): CardSide {
  const space = { top: ay, bottom: 1 - ay, left: ax, right: 1 - ax }
  const vertical: CardSide = space.bottom >= space.top ? 'bottom' : 'top'
  const horizontal: CardSide = space.right >= space.left ? 'right' : 'left'
  // Prefer vertical unless a horizontal side has clearly more room.
  return space[horizontal] > space[vertical] * 1.5 ? horizontal : vertical
}

/**
 * The callout card. Rendered in the player's NON-zoomed layer so its text stays
 * crisp; positioned from the element's post-zoom screen anchor (fractions 0..1).
 */
export function ElementCardView({
  element,
  ax,
  ay,
  onAdvance,
}: {
  element: StepElement
  ax: number
  ay: number
  onAdvance: () => void
}) {
  const { t } = useTranslation()
  const card = element.card
  if (!card || (!card.title && !card.body && !card.showNext)) return null

  const side = cardSide(ax, ay)
  const gap = 14
  const transforms: Record<CardSide, string> = {
    bottom: `translate(-50%, ${gap}px)`,
    top: `translate(-50%, calc(-100% - ${gap}px))`,
    right: `translate(${gap}px, -50%)`,
    left: `translate(calc(-100% - ${gap}px), -50%)`,
  }

  return (
    <div
      className="absolute pointer-events-auto rounded-lg p-3 max-w-[260px] z-20"
      style={{
        left: `${ax * 100}%`,
        top: `${ay * 100}%`,
        transform: transforms[side],
        background: '#14213D',
        color: '#fff',
        boxShadow: '0 8px 28px rgba(0,0,0,0.35)',
      }}
    >
      {card.title && <div className="font-semibold text-sm mb-1">{card.title}</div>}
      {card.body && <div className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.8)' }}>{card.body}</div>}
      {card.showNext && (
        <button
          onClick={onAdvance}
          className="mt-2.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white"
          style={{ background: '#6366F1' }}
        >
          {t('studio.next')} ›
        </button>
      )}
    </div>
  )
}
