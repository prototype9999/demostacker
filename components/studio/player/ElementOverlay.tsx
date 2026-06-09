'use client'

import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { StepElement, IntroCard, ExitCard, ElementCard } from '@/lib/studio/types'
import EditableText from '@/components/studio/EditableText'

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)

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
        border: '2px solid rgba(250, 122, 5,0.7)',
        background: 'rgba(250, 122, 5,0.08)',
        cursor: clickable ? 'pointer' : 'default',
      }}
    >
      {element.label && (
        <span
          className="absolute -top-2 -left-2 px-1.5 py-0.5 rounded text-[10px] font-bold text-white whitespace-nowrap"
          style={{ background: '#FA7A05' }}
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
          style={{ background: '#FA7A05', animation: 'studio-dot-ring 1.8s ease-out infinite' }}
        />
        <span
          className="absolute rounded-full"
          style={{ inset: 4, background: '#FA7A05', boxShadow: '0 0 0 3px rgba(255,255,255,0.9)' }}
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
  editable,
  onChange,
  manual,
  containerRef,
}: {
  element: StepElement
  ax: number
  ay: number
  onAdvance: () => void
  editable?: boolean
  onChange?: (patch: Partial<ElementCard>) => void
  /** Card is manually placed: ax/ay are its top-left, not the beacon anchor. */
  manual?: boolean
  /** The frame element, used to convert pointer deltas into normalized coords. */
  containerRef?: { current: HTMLElement | null }
}) {
  const { t } = useTranslation()
  const cardRef = useRef<HTMLDivElement>(null)
  const card = element.card
  // In editable mode an empty card must still render so it can be typed into.
  if (!card || (!editable && !card.title && !card.body && !card.showNext)) return null

  const side = cardSide(ax, ay)
  const gap = 18
  const transforms: Record<CardSide, string> = {
    bottom: `translate(-50%, ${gap}px)`,
    top: `translate(-50%, calc(-100% - ${gap}px))`,
    right: `translate(${gap}px, -50%)`,
    left: `translate(calc(-100% - ${gap}px), -50%)`,
  }
  const hasWidth = card.w != null

  // Drag the header grip to reposition (switches the card to manual placement).
  const beginMove = (e: React.MouseEvent) => {
    if (!editable || !containerRef?.current || !cardRef.current) return
    e.preventDefault(); e.stopPropagation()
    const cont = containerRef.current.getBoundingClientRect()
    const rect = cardRef.current.getBoundingClientRect()
    const baseX = (rect.left - cont.left) / cont.width
    const baseY = (rect.top - cont.top) / cont.height
    const sx = e.clientX, sy = e.clientY
    const move = (ev: MouseEvent) =>
      onChange?.({
        x: clamp01(baseX + (ev.clientX - sx) / cont.width),
        y: clamp01(baseY + (ev.clientY - sy) / cont.height),
      })
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  // Drag the corner to resize the card width (keeps the top-left fixed).
  const beginResize = (e: React.MouseEvent) => {
    if (!editable || !containerRef?.current || !cardRef.current) return
    e.preventDefault(); e.stopPropagation()
    const cont = containerRef.current.getBoundingClientRect()
    const rect = cardRef.current.getBoundingClientRect()
    const baseW = rect.width / cont.width
    const baseX = (rect.left - cont.left) / cont.width
    const baseY = (rect.top - cont.top) / cont.height
    const needPos = card.x == null || card.y == null
    const sx = e.clientX
    const move = (ev: MouseEvent) => {
      const w = Math.min(Math.max(baseW + (ev.clientX - sx) / cont.width, 0.12), 0.9)
      onChange?.(needPos ? { x: baseX, y: baseY, w } : { w })
    }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  return (
    <div
      ref={cardRef}
      className="absolute pointer-events-auto rounded-lg p-3 z-20"
      onMouseDown={editable ? (e) => e.stopPropagation() : undefined}
      style={{
        left: `${ax * 100}%`,
        top: `${ay * 100}%`,
        transform: manual ? 'none' : transforms[side],
        width: hasWidth ? `${card.w! * 100}%` : undefined,
        maxWidth: hasWidth ? 'none' : 260,
        background: '#14213D',
        color: '#fff',
        animation: editable ? 'none' : 'studio-card-breathe 2.6s ease-in-out infinite',
      }}
    >
      {editable && (
        <>
          {/* Drag grip + reset-to-auto */}
          <div
            onMouseDown={beginMove}
            title={t('studio.cardMove')}
            className="absolute left-1/2 -translate-x-1/2 -top-3 flex items-center gap-1.5 px-2 py-1 rounded-md"
            style={{ background: '#FA7A05', cursor: 'move', zIndex: 30 }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="#fff" aria-hidden>
              <circle cx="8" cy="6" r="1.6" /><circle cx="16" cy="6" r="1.6" />
              <circle cx="8" cy="12" r="1.6" /><circle cx="16" cy="12" r="1.6" />
              <circle cx="8" cy="18" r="1.6" /><circle cx="16" cy="18" r="1.6" />
            </svg>
            {manual && (
              <button
                onMouseDown={(e) => { e.stopPropagation(); e.preventDefault() }}
                onClick={() => onChange?.({ x: undefined, y: undefined, w: undefined })}
                title={t('studio.cardResetPos')}
                aria-label={t('studio.cardResetPos')}
                style={{ display: 'flex', width: 14, height: 14 }}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" />
                </svg>
              </button>
            )}
          </div>
          {/* Resize handle */}
          <div
            onMouseDown={beginResize}
            title={t('studio.cardResize')}
            className="absolute -bottom-1.5 -right-1.5 rounded-sm"
            style={{ width: 12, height: 12, background: '#fff', border: '1.5px solid #FA7A05', cursor: 'nwse-resize', zIndex: 30 }}
          />
        </>
      )}

      {editable ? (
        <EditableText
          value={card.title ?? ''}
          onChange={(v) => onChange?.({ title: v })}
          placeholder={t('studio.cardTitle')}
          ariaLabel={t('studio.cardTitle')}
          className="font-semibold text-sm mb-1"
        />
      ) : (
        card.title && <div className="font-semibold text-sm mb-1">{card.title}</div>
      )}
      {editable ? (
        <div style={{ color: 'rgba(255,255,255,0.8)' }}>
          <EditableText
            value={card.body ?? ''}
            onChange={(v) => onChange?.({ body: v })}
            placeholder={t('studio.cardBody')}
            ariaLabel={t('studio.cardBody')}
            multiline
            className="text-xs leading-relaxed"
          />
        </div>
      ) : (
        card.body && <div className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.8)' }}>{card.body}</div>
      )}
      {card.showNext && (
        <button
          onClick={editable ? undefined : onAdvance}
          className="mt-2.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white"
          style={{ background: '#FA7A05' }}
        >
          {t('studio.next')} ›
        </button>
      )}
      <style jsx>{`
        @keyframes studio-card-breathe {
          0%, 100% { box-shadow: 0 8px 24px rgba(0,0,0,0.30), 0 0 0 0 rgba(250, 122, 5,0.45); }
          50% { box-shadow: 0 10px 30px rgba(0,0,0,0.38), 0 0 0 5px rgba(250, 122, 5,0); }
        }
      `}</style>
    </div>
  )
}

/** Centered welcome card shown over the first step until the viewer starts. */
export function IntroOverlay({
  intro,
  onStart,
  editable,
  onChange,
}: {
  intro: IntroCard
  onStart: () => void
  editable?: boolean
  onChange?: (patch: Partial<IntroCard>) => void
}) {
  const { t } = useTranslation()
  return (
    <div
      className={`absolute inset-0 z-30 flex items-center justify-center ${editable ? 'pointer-events-none' : 'pointer-events-auto'}`}
      style={{ background: 'rgba(6,10,18,0.55)', backdropFilter: 'blur(2px)' }}
    >
      <div
        className={`rounded-2xl p-6 max-w-md text-center mx-4 ${editable ? 'pointer-events-auto' : ''}`}
        onMouseDown={editable ? (e) => e.stopPropagation() : undefined}
        style={{ background: '#14213D', color: '#fff', boxShadow: '0 20px 60px rgba(0,0,0,0.45)', animation: 'studio-card-breathe 2.6s ease-in-out infinite' }}
      >
        {editable ? (
          <EditableText
            value={intro.title ?? ''}
            onChange={(v) => onChange?.({ title: v })}
            placeholder={t('studio.welcomeTitle')}
            ariaLabel={t('studio.welcomeTitle')}
            className="text-xl font-bold mb-2"
          />
        ) : (
          intro.title && <div className="text-xl font-bold mb-2">{intro.title}</div>
        )}
        {editable ? (
          <div style={{ color: 'rgba(255,255,255,0.82)' }}>
            <EditableText
              value={intro.body ?? ''}
              onChange={(v) => onChange?.({ body: v })}
              placeholder={t('studio.welcomeBody')}
              ariaLabel={t('studio.welcomeBody')}
              multiline
              className="text-sm leading-relaxed mb-5"
            />
          </div>
        ) : (
          intro.body && <div className="text-sm leading-relaxed mb-5" style={{ color: 'rgba(255,255,255,0.82)' }}>{intro.body}</div>
        )}
        <button
          onClick={editable ? undefined : onStart}
          className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white"
          style={{ background: '#FA7A05' }}
        >
          {t('studio.start')} ›
        </button>
      </div>
      <style jsx>{`
        @keyframes studio-card-breathe {
          0%, 100% { box-shadow: 0 20px 60px rgba(0,0,0,0.45), 0 0 0 0 rgba(250, 122, 5,0.45); }
          50% { box-shadow: 0 22px 66px rgba(0,0,0,0.5), 0 0 0 6px rgba(250, 122, 5,0); }
        }
      `}</style>
    </div>
  )
}

/** Centered closing card shown over the last step once the viewer reaches the end. */
export function ExitOverlay({
  outro,
  onReplay,
  editable,
  onChange,
}: {
  outro: ExitCard
  onReplay: () => void
  editable?: boolean
  onChange?: (patch: Partial<ExitCard>) => void
}) {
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
      className={`absolute inset-0 z-30 flex items-center justify-center ${editable ? 'pointer-events-none' : 'pointer-events-auto'}`}
      style={{ background: 'rgba(6,10,18,0.6)', backdropFilter: 'blur(2px)' }}
    >
      <div
        className={`rounded-2xl p-7 max-w-lg text-center mx-4 ${editable ? 'pointer-events-auto' : ''}`}
        onMouseDown={editable ? (e) => e.stopPropagation() : undefined}
        style={{ background: '#14213D', color: '#fff', boxShadow: '0 20px 60px rgba(0,0,0,0.45)', animation: 'studio-card-breathe 2.6s ease-in-out infinite' }}
      >
        {editable ? (
          <EditableText
            value={outro.title ?? ''}
            onChange={(v) => onChange?.({ title: v })}
            placeholder={t('studio.exitTitle')}
            ariaLabel={t('studio.exitTitle')}
            className="text-xl font-bold mb-2"
          />
        ) : (
          <div className="text-xl font-bold mb-2">{outro.title || t('studio.finish')}</div>
        )}
        {editable ? (
          <div style={{ color: 'rgba(255,255,255,0.82)' }}>
            <EditableText
              value={outro.body ?? ''}
              onChange={(v) => onChange?.({ body: v })}
              placeholder={t('studio.exitBody')}
              ariaLabel={t('studio.exitBody')}
              multiline
              className="text-sm leading-relaxed mb-5"
            />
          </div>
        ) : (
          outro.body && <div className="text-sm leading-relaxed mb-5" style={{ color: 'rgba(255,255,255,0.82)' }}>{outro.body}</div>
        )}

        <div className="flex flex-col items-center gap-2">
          {editable ? (
            <div
              className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white inline-flex items-center"
              style={{ background: '#FA7A05' }}
            >
              <EditableText
                value={cta?.label ?? ''}
                onChange={(v) => onChange?.({ cta: { ...cta, label: v } })}
                placeholder={t('studio.ctaLabel')}
                ariaLabel={t('studio.ctaLabel')}
                className="text-sm font-semibold text-center"
                fullWidth={false}
              />
              <span className="pl-1">›</span>
            </div>
          ) : (
            ctaHref && (
              <a
                href={ctaHref}
                {...(ctaExternal ? { target: '_blank', rel: 'noreferrer' } : {})}
                className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white inline-block"
                style={{ background: '#FA7A05' }}
              >
                {ctaLabel} ›
              </a>
            )
          )}
          <button onClick={editable ? undefined : onReplay} className="text-xs underline" style={{ color: 'rgba(255,255,255,0.7)' }}>
            ↺ {t('studio.replay')}
          </button>
        </div>
      </div>
      <style jsx>{`
        @keyframes studio-card-breathe {
          0%, 100% { box-shadow: 0 20px 60px rgba(0,0,0,0.45), 0 0 0 0 rgba(250, 122, 5,0.45); }
          50% { box-shadow: 0 22px 66px rgba(0,0,0,0.5), 0 0 0 6px rgba(250, 122, 5,0); }
        }
      `}</style>
    </div>
  )
}
