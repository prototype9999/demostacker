'use client'

import { useTranslation } from 'react-i18next'
import type { StepElement, IntroCard, ExitCard } from '@/lib/studio/types'

// Subtle, static region highlight. The pulsing "alive" cue is carried by the
// TravelingDot (below) so the highlight itself stays calm and readable.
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
        border: '2px solid rgba(99,102,241,0.7)',
        background: 'rgba(99,102,241,0.08)',
        cursor: clickable ? 'pointer' : 'default',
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
    </div>
  )
}

/**
 * A single pulsing dot that travels from element to element as the step changes.
 * Lives in the player's non-zoomed layer and transitions its position so it
 * appears to glide to the next location.
 */
export function TravelingDot({ ax, ay }: { ax: number; ay: number }) {
  return (
    <div
      className="absolute"
      style={{
        left: `${ax * 100}%`,
        top: `${ay * 100}%`,
        transform: 'translate(-50%, -50%)',
        transition: 'left 550ms cubic-bezier(.4,0,.2,1), top 550ms cubic-bezier(.4,0,.2,1)',
      }}
    >
      <span className="block relative" style={{ width: 18, height: 18 }}>
        <span
          className="absolute inset-0 rounded-full"
          style={{ background: '#6366F1', animation: 'studio-dot-ring 1.8s ease-out infinite' }}
        />
        <span
          className="absolute rounded-full"
          style={{ inset: 4, background: '#6366F1', boxShadow: '0 0 0 3px rgba(255,255,255,0.9)' }}
        />
      </span>
      <style jsx>{`
        @keyframes studio-dot-ring {
          0% { transform: scale(0.6); opacity: 0.55; }
          100% { transform: scale(2.4); opacity: 0; }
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
  return space[horizontal] > space[vertical] * 1.5 ? horizontal : vertical
}

/**
 * The callout card. Rendered in the player's NON-zoomed layer so its text stays
 * crisp; positioned from the element's post-zoom screen anchor (fractions 0..1).
 * Pulses subtly to signal it's interactive.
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
  const gap = 18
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
        animation: 'studio-card-breathe 2.6s ease-in-out infinite',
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
      <style jsx>{`
        @keyframes studio-card-breathe {
          0%, 100% { box-shadow: 0 8px 24px rgba(0,0,0,0.30), 0 0 0 0 rgba(99,102,241,0.45); }
          50% { box-shadow: 0 10px 30px rgba(0,0,0,0.38), 0 0 0 5px rgba(99,102,241,0); }
        }
      `}</style>
    </div>
  )
}

/** Centered welcome card shown over the first step until the viewer starts. */
export function IntroOverlay({ intro, onStart }: { intro: IntroCard; onStart: () => void }) {
  const { t } = useTranslation()
  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center pointer-events-auto"
      style={{ background: 'rgba(6,10,18,0.55)', backdropFilter: 'blur(2px)' }}
    >
      <div
        className="rounded-2xl p-6 max-w-md text-center mx-4"
        style={{ background: '#14213D', color: '#fff', boxShadow: '0 20px 60px rgba(0,0,0,0.45)', animation: 'studio-card-breathe 2.6s ease-in-out infinite' }}
      >
        {intro.title && <div className="text-xl font-bold mb-2">{intro.title}</div>}
        {intro.body && <div className="text-sm leading-relaxed mb-5" style={{ color: 'rgba(255,255,255,0.82)' }}>{intro.body}</div>}
        <button
          onClick={onStart}
          className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white"
          style={{ background: '#6366F1' }}
        >
          {t('studio.start')} ›
        </button>
      </div>
      <style jsx>{`
        @keyframes studio-card-breathe {
          0%, 100% { box-shadow: 0 20px 60px rgba(0,0,0,0.45), 0 0 0 0 rgba(99,102,241,0.45); }
          50% { box-shadow: 0 22px 66px rgba(0,0,0,0.5), 0 0 0 6px rgba(99,102,241,0); }
        }
      `}</style>
    </div>
  )
}

/** Centered closing card shown over the last step once the viewer reaches the end. */
export function ExitOverlay({ outro, onReplay }: { outro: ExitCard; onReplay: () => void }) {
  const { t } = useTranslation()
  const cta = outro.cta
  const url = cta?.url?.trim()
  const isDemo = cta?.type === 'demo' || (!url && !!cta?.demoToken)
  const ctaHref = isDemo
    ? (cta?.demoToken ? `/d/?token=${cta.demoToken}` : null)
    : (url ?? (cta?.demoToken ? `/d/?token=${cta.demoToken}` : null))
  const ctaExternal = !isDemo && !!url
  const ctaLabel = cta?.label?.trim() || (isDemo ? t('studio.nextDemo') : t('studio.continue'))

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center pointer-events-auto"
      style={{ background: 'rgba(6,10,18,0.6)', backdropFilter: 'blur(2px)' }}
    >
      <div
        className="rounded-2xl p-7 max-w-lg text-center mx-4"
        style={{ background: '#14213D', color: '#fff', boxShadow: '0 20px 60px rgba(0,0,0,0.45)', animation: 'studio-card-breathe 2.6s ease-in-out infinite' }}
      >
        <div className="text-xl font-bold mb-2">{outro.title || t('studio.finish')}</div>
        {outro.body && <div className="text-sm leading-relaxed mb-5" style={{ color: 'rgba(255,255,255,0.82)' }}>{outro.body}</div>}

        <div className="flex flex-col items-center gap-2">
          {ctaHref && (
            <a
              href={ctaHref}
              {...(ctaExternal ? { target: '_blank', rel: 'noreferrer' } : {})}
              className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white inline-block"
              style={{ background: '#6366F1' }}
            >
              {ctaLabel} ›
            </a>
          )}
          <button onClick={onReplay} className="text-xs underline" style={{ color: 'rgba(255,255,255,0.7)' }}>
            ↺ {t('studio.replay')}
          </button>
        </div>
      </div>
      <style jsx>{`
        @keyframes studio-card-breathe {
          0%, 100% { box-shadow: 0 20px 60px rgba(0,0,0,0.45), 0 0 0 0 rgba(99,102,241,0.45); }
          50% { box-shadow: 0 22px 66px rgba(0,0,0,0.5), 0 0 0 6px rgba(99,102,241,0); }
        }
      `}</style>
    </div>
  )
}
