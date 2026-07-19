'use client'

import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { StepElement, IntroCard, ExitCard, ElementCard } from '@/lib/studio/types'
import { elementKind, isRegionElement } from '@/lib/studio/types'
import type { CardAlign, CardSide } from '@/lib/studio/placement'
import { CARD_OFFSET, DOT_SIZE, TOOLTIP_GAP, cardTransform, isPointRegion, resolvePlacement, rotatePlacement, tailStyle } from '@/lib/studio/placement'
import EditableText from '@/components/studio/EditableText'
import PageHero, { isLightBg } from './PageHero'

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)

/** Tint a hex colour to an rgba() string; falls back to brand orange. */
export function rgba(hex: string | undefined, alpha: number): string {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex ?? '')
  if (!m) return `rgba(250,122,5,${alpha})`
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16))
  return `rgba(${r},${g},${b},${alpha})`
}

/** Convert a YouTube/Vimeo watch URL to an embeddable iframe src; else null. */
export function videoEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\./, '')
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const id = u.searchParams.get('v')
      return id ? `https://www.youtube.com/embed/${id}` : null
    }
    if (host === 'youtu.be') return `https://www.youtube.com/embed${u.pathname}`
    if (host === 'vimeo.com') return `https://player.vimeo.com/video${u.pathname}`
    return null
  } catch {
    return null
  }
}

/**
 * The styled beacon dot that sits on a region highlight. `beaconStyle` selects
 * the treatment: pulse (animated ring), solid (static glow), outline (hollow).
 */
export function BeaconDot({ accent, style }: { accent: string; style: 'pulse' | 'solid' | 'outline' }) {
  return (
    <span className="absolute" style={{ right: -9, bottom: -9, width: 18, height: 18 }}>
      {style === 'pulse' && (
        <span className="absolute inset-0 rounded-full" style={{ background: accent, animation: 'studio-dot-ring 1.8s ease-out infinite' }} />
      )}
      <span
        className="absolute rounded-full"
        style={
          style === 'outline'
            ? { inset: 0, background: '#fff', border: `3px solid ${accent}` }
            : { inset: 0, background: accent, boxShadow: `0 0 0 4px ${rgba(accent, 0.22)}` }
        }
      />
      <style jsx>{`
        @keyframes studio-dot-ring { 0% { transform: scale(0.6); opacity: 0.5; } 100% { transform: scale(2.4); opacity: 0; } }
      `}</style>
    </span>
  )
}

/**
 * The big hotspot dot: the hotspot's visual identity in the non-zoomed overlay
 * layer. `beaconStyle` keeps the pulse / solid / outline treatments.
 */
export function BigDot({ accent, style, clickable }: { accent: string; style: 'pulse' | 'solid' | 'outline'; clickable?: boolean }) {
  return (
    <span className="block relative" style={{ width: DOT_SIZE, height: DOT_SIZE, cursor: clickable ? 'pointer' : undefined }}>
      {style === 'pulse' && (
        <span className="absolute inset-0 rounded-full" style={{ background: accent, animation: 'studio-dot-ring 1.8s ease-out infinite' }} />
      )}
      <span
        className="absolute rounded-full"
        style={
          style === 'outline'
            ? { inset: 0, background: '#fff', border: `4px solid ${accent}` }
            : { inset: 0, background: accent, boxShadow: `0 0 0 5px ${rgba(accent, 0.22)}` }
        }
      />
      <style jsx>{`
        @keyframes studio-dot-ring { 0% { transform: scale(0.6); opacity: 0.5; } 100% { transform: scale(2.2); opacity: 0; } }
      `}</style>
    </span>
  )
}

/** Toggleable hotspot region highlight: dashed frame + corner focus brackets. */
export function SpotlightBrackets({ accent }: { accent: string }) {
  return (
    <span aria-hidden className="absolute pointer-events-none" style={{ inset: 0 }}>
      <span className="absolute" style={{ inset: 0, borderRadius: 14, border: `1.5px dashed ${rgba(accent, 0.55)}`, background: rgba(accent, 0.05) }} />
      {(['nw', 'ne', 'sw', 'se'] as const).map((c) => (
        <span key={c} className="absolute" style={spotlightBracket(c, accent)} />
      ))}
    </span>
  )
}

function spotlightBracket(c: 'nw' | 'ne' | 'sw' | 'se', accent: string): React.CSSProperties {
  const len = 16
  const off = -4
  const bw = 3
  const base: React.CSSProperties = { width: len, height: len, borderColor: accent, borderStyle: 'solid', borderWidth: 0 }
  const map: Record<typeof c, React.CSSProperties> = {
    nw: { top: off, left: off, borderTopWidth: bw, borderLeftWidth: bw, borderTopLeftRadius: 5 },
    ne: { top: off, right: off, borderTopWidth: bw, borderRightWidth: bw, borderTopRightRadius: 5 },
    sw: { bottom: off, left: off, borderBottomWidth: bw, borderLeftWidth: bw, borderBottomLeftRadius: 5 },
    se: { bottom: off, right: off, borderBottomWidth: bw, borderRightWidth: bw, borderBottomRightRadius: 5 },
  }
  return { ...base, ...map[c] }
}

/**
 * Dim everything around a region: one region-shaped div whose huge box-shadow
 * paints the dim while the clipping wrapper confines it to the frame. Purely
 * visual — clicks pass through. Two backdrop hotspots on one step will dim
 * each other's cutout; accepted.
 */
export function BackdropCutout({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden rounded-lg pointer-events-none" style={{ zIndex: 5 }}>
      <div
        className="absolute"
        style={{
          left: `${x * 100}%`,
          top: `${y * 100}%`,
          width: `${w * 100}%`,
          height: `${h * 100}%`,
          borderRadius: 14,
          boxShadow: '0 0 0 9999px rgba(6,10,18,0.45)',
        }}
      />
    </div>
  )
}

// Region highlight (hotspot / tooltip): a softly-pulsing rounded frame that draws
// the viewer's attention to an on-screen area, with a styled beacon dot at the
// corner. Modal element types render via ModalView instead.
export function Beacon({ element, onAdvance, onNavigate, defaultAccent, defaultBeaconStyle }: { element: StepElement; onAdvance: () => void; onNavigate?: (target: string) => void; defaultAccent?: string; defaultBeaconStyle?: 'pulse' | 'solid' | 'outline' }) {
  if (!isRegionElement(element)) return null
  // Free-roam (Clone Mode): a target jumps to that step; otherwise fall back to
  // the linear click-to-advance behaviour.
  const onClick = element.target && onNavigate ? () => onNavigate(element.target!) : element.clickAdvance ? onAdvance : undefined
  const clickable = !!onClick
  // Per-element style wins; else the demo default; else brand orange.
  const accent = element.color || defaultAccent || '#FA7A05'
  const style = element.beaconStyle ?? defaultBeaconStyle ?? 'pulse'

  // Hotspots: the big dot + card live in the non-zoomed overlay layer; this
  // (zoomed) layer carries the toggleable spotlight brackets, the backdrop dim
  // and the invisible click region.
  if (elementKind(element) === 'hotspot') {
    const spotlightOn = (element.spotlight ?? true) && !isPointRegion(element)
    return (
      <>
        {element.backdrop === true && <BackdropCutout x={element.x} y={element.y} w={element.w} h={element.h} />}
        <div
          className="absolute"
          onClick={onClick}
          style={{
            left: `${element.x * 100}%`,
            top: `${element.y * 100}%`,
            width: `${element.w * 100}%`,
            height: `${element.h * 100}%`,
            borderRadius: 14,
            cursor: clickable ? 'pointer' : 'default',
            zIndex: 6,
          }}
        >
          {spotlightOn && <SpotlightBrackets accent={accent} />}
          {spotlightOn && element.label && (
            <span
              className="absolute -top-2 -left-2 px-1.5 py-0.5 rounded text-[10px] font-bold text-white whitespace-nowrap"
              style={{ background: accent }}
            >
              {element.label}
            </span>
          )}
        </div>
      </>
    )
  }

  return (
    <div
      className="absolute"
      onClick={onClick}
      style={{
        left: `${element.x * 100}%`,
        top: `${element.y * 100}%`,
        width: `${element.w * 100}%`,
        height: `${element.h * 100}%`,
        borderRadius: 14,
        border: `2.5px solid ${rgba(accent, 0.85)}`,
        background: rgba(accent, 0.06),
        cursor: clickable ? 'pointer' : 'default',
        animation: 'studio-area-pulse 2.1s ease-in-out infinite',
        ['--ds-glow' as string]: rgba(accent, 0.2),
      } as React.CSSProperties}
    >
      {element.label && (
        <span
          className="absolute -top-2 -left-2 px-1.5 py-0.5 rounded text-[10px] font-bold text-white whitespace-nowrap"
          style={{ background: accent }}
        >
          {element.label}
        </span>
      )}
      <BeaconDot accent={accent} style={style} />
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

/**
 * The hotspot's big dot as rendered beside a card: projected anchor plus the
 * resolved placement (side/align decide both where the dot rides the region
 * edge and where the card hangs off the dot — resolved once by the caller so
 * dot and card can never disagree).
 */
export type CardDot = {
  ax: number
  ay: number
  side: CardSide
  align: CardAlign
  accent: string
  beaconStyle: 'pulse' | 'solid' | 'outline'
  onClick?: () => void
}

/**
 * The callout card. Rendered in the player's NON-zoomed layer so its text stays
 * crisp; positioned from the element's post-zoom screen anchor (fractions 0..1).
 * Pulses subtly to signal it's interactive. When `dot` is given (hotspots) the
 * big dot renders at its own anchor and the card floats beside it with a gap
 * and a tail pointing back at the dot.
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
  defaultAccent,
  dot,
  stepIndex,
  stepTotal,
  onBack,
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
  /** Demo-level accent inherited when the element has no color of its own. */
  defaultAccent?: string
  /** Hotspots: render the big dot at this anchor with this placement. */
  dot?: CardDot
  /** Current step (0-based) / step count, for the card's "n/total" counter. */
  stepIndex?: number
  stepTotal?: number
  /** Previous-step navigation for the card's back arrow. */
  onBack?: () => void
}) {
  const { t } = useTranslation()
  const cardRef = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState(false)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const card = element.card
  // In editable mode an empty card must still render so it can be typed into.
  const hasCard = !!card && (!!editable || !!(card.title || card.body || card.showNext || card.stepNumber || card.backArrow))
  if (!dot && !hasCard) return null

  // Side/alignment: the caller resolved them for hotspots (dot present);
  // tooltips keep resolving the free-space side from their anchor.
  const { side, align } = dot ? { side: dot.side, align: dot.align } : resolvePlacement(card?.placement, ax, ay)
  const offset = dot ? CARD_OFFSET : TOOLTIP_GAP
  const hasWidth = card?.w != null

  // Player-only: collapse the card to just the dot until dot/card is hovered.
  // A short grace timer lets the pointer cross the gap between them.
  const collapsible = !!dot && !!card?.hideOnMouseOut && !editable
  const collapsed = collapsible && !hovered
  const enter = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current)
    setHovered(true)
  }
  const leave = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setHovered(false), 150)
  }
  const hoverProps = collapsible ? { onMouseEnter: enter, onMouseLeave: leave } : {}

  // Tooltips render as a coloured bubble (driven by the element accent) with a
  // tail pointing back at the beacon; hotspot cards stay the neutral navy panel.
  const kind = elementKind(element)
  const accent = element.color || defaultAccent || '#FA7A05'
  const bubble = kind === 'tooltip' ? accent : '#14213D'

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
    if (!editable || !card || !containerRef?.current || !cardRef.current) return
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
    <>
      {dot && (
        <div
          className="absolute z-20 pointer-events-auto"
          style={{ left: `${dot.ax * 100}%`, top: `${dot.ay * 100}%`, transform: 'translate(-50%, -50%)' }}
          onClick={dot.onClick}
          {...hoverProps}
        >
          <BigDot accent={dot.accent} style={dot.beaconStyle} clickable={!!dot.onClick} />
        </div>
      )}
      {card && hasCard && (
    <div
      ref={cardRef}
      className="absolute rounded-lg p-3 z-20"
      onMouseDown={editable ? (e) => e.stopPropagation() : undefined}
      {...hoverProps}
      style={{
        left: `${ax * 100}%`,
        top: `${ay * 100}%`,
        transform: manual ? 'none' : cardTransform(side, align, offset),
        width: hasWidth ? `${card.w! * 100}%` : undefined,
        maxWidth: hasWidth ? 'none' : 260,
        background: bubble,
        color: '#fff',
        animation: editable ? 'none' : 'studio-card-breathe 2.6s ease-in-out infinite',
        opacity: collapsed ? 0 : 1,
        pointerEvents: collapsed ? 'none' : 'auto',
        transition: collapsible ? 'opacity 180ms ease' : undefined,
      }}
    >
      {!manual && !card.hidePointer && (
        <span
          aria-hidden
          className="absolute"
          style={{ width: 12, height: 12, background: bubble, transform: 'rotate(45deg)', ...tailStyle(side, align) }}
        />
      )}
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
            {/* Rotate the card to the next side clockwise (also ⇧R) */}
            <button
              onMouseDown={(e) => { e.stopPropagation(); e.preventDefault() }}
              onClick={() => onChange?.({ placement: rotatePlacement(card.placement, side), x: undefined, y: undefined })}
              title={t('studio.rotateCard')}
              aria-label={t('studio.rotateCard')}
              style={{ display: 'flex', width: 14, height: 14 }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 3v5h-5" />
              </svg>
            </button>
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
      {(card.backArrow || card.stepNumber || card.showNext) && (
        <div className="mt-2.5 flex items-center gap-2.5">
          {card.backArrow && (
            <button
              onClick={editable || !onBack ? undefined : onBack}
              disabled={!editable && !onBack}
              title={t('studio.prevStep')}
              aria-label={t('studio.prevStep')}
              className="w-6 h-6 grid place-items-center rounded-md"
              style={{ color: '#fff', opacity: editable || onBack ? 1 : 0.4 }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M19 12H5" /><path d="M12 19l-7-7 7-7" />
              </svg>
            </button>
          )}
          {card.stepNumber && stepIndex != null && stepTotal != null && (
            <span className="text-xs font-semibold tabular-nums" style={{ color: 'rgba(255,255,255,0.85)' }}>
              {stepIndex + 1}/{stepTotal}
            </span>
          )}
          {card.showNext && (
            <button
              onClick={editable ? undefined : onAdvance}
              className="ml-auto px-3 py-1.5 rounded-md text-xs font-semibold"
              style={kind === 'tooltip' ? { background: '#fff', color: bubble } : { background: accent, color: '#fff' }}
            >
              {t('studio.next')} ›
            </button>
          )}
        </div>
      )}
      <style jsx>{`
        @keyframes studio-card-breathe {
          0%, 100% { box-shadow: 0 8px 24px rgba(0,0,0,0.30), 0 0 0 0 rgba(250, 122, 5,0.45); }
          50% { box-shadow: 0 10px 30px rgba(0,0,0,0.38), 0 0 0 5px rgba(250, 122, 5,0); }
        }
      `}</style>
    </div>
      )}
    </>
  )
}

/** Dimmed full-step backdrop used by the modal element overlays. */
function Centered({ editable, onSelect, children }: { editable?: boolean; onSelect?: () => void; children: React.ReactNode }) {
  return (
    <div
      className={`absolute inset-0 z-30 flex items-center justify-center ${editable ? 'pointer-events-none' : 'pointer-events-auto'}`}
      style={{ background: 'rgba(6,10,18,0.55)', backdropFilter: 'blur(2px)' }}
    >
      <div
        className={editable ? 'pointer-events-auto' : ''}
        onMouseDown={editable ? (e) => { e.stopPropagation(); onSelect?.() } : undefined}
      >
        {children}
      </div>
    </div>
  )
}

/** Editor type for the modal element types: select + one-click edit / delete. */
export type ModalEditor = { selected: boolean; onSelect: () => void; onEdit: () => void; onDelete: () => void }

// Selection ring + edit/delete actions anchored to a modal card (editor only).
function ModalChrome({ editor, children }: { editor?: ModalEditor; children: React.ReactNode }) {
  const { t } = useTranslation()
  if (!editor) return <>{children}</>
  const stop = (e: React.MouseEvent) => { e.stopPropagation(); e.preventDefault() }
  return (
    <div className="relative">
      {editor.selected && <span aria-hidden className="absolute pointer-events-none" style={{ inset: -6, borderRadius: 20, border: '1.5px dashed #8b5cf6' }} />}
      {children}
      <div className="absolute flex flex-col gap-1 p-1 rounded-lg" style={{ top: -2, right: -44, background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-md)' }}>
        <button onMouseDown={stop} onClick={editor.onEdit} className="w-7 h-7 grid place-items-center rounded-md" style={{ color: 'var(--text)' }} title={t('studio.editElement')}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
        </button>
        <button onMouseDown={stop} onClick={editor.onDelete} className="w-7 h-7 grid place-items-center rounded-md" style={{ color: '#dc2626' }} title={t('studio.delete')}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" /></svg>
        </button>
      </div>
    </div>
  )
}

/** The "Generate with AI / Upload Manually" placeholder for an empty media modal. */
function MediaPlaceholder() {
  const { t } = useTranslation()
  const Card = ({ icon, label, soon }: { icon: React.ReactNode; label: string; soon?: boolean }) => (
    <div className="flex-1 rounded-xl flex flex-col items-center justify-center gap-2 p-5 text-center" style={{ background: '#fff', border: '1px solid var(--border)' }}>
      <span style={{ color: 'var(--primary-ink)' }}>{icon}</span>
      <span className="text-[13px] font-semibold" style={{ color: 'var(--text)' }}>{label}</span>
      {soon && <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full" style={{ background: 'var(--surface)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>{t('studio.soon')}</span>}
    </div>
  )
  return (
    <div className="absolute inset-0 flex items-center gap-3 p-4" style={{ background: 'var(--panel-2)' }}>
      <Card soon icon={<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="m8 13 2.5-3 3 4 2-2.5L19 17H5z" /><path d="M16 3l1 2 2 1-2 1-1 2-1-2-2-1 2-1z" /></svg>} label={t('studio.generateAi')} />
      <span className="text-[11px] font-bold px-2 py-1 rounded-full" style={{ background: 'var(--panel)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>{t('studio.orDivider')}</span>
      <Card icon={<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>} label={t('studio.uploadManually')} />
    </div>
  )
}

/**
 * Centered overlay for the modal element types (media modal / text modal).
 * Shown over the step; the action button advances. Region types use Beacon.
 */
export function ModalView({ element, onAdvance, editable, editor, defaultAccent }: { element: StepElement; onAdvance: () => void; editable?: boolean; editor?: ModalEditor; defaultAccent?: string }) {
  const { t } = useTranslation()
  const kind = elementKind(element)
  if (kind !== 'mediaModal' && kind !== 'textModal') return null
  const modal = element.modal ?? {}
  const accent = element.color || defaultAccent || '#FA7A05'
  const title = modal.title?.trim() || t('studio.yourTitleHere')
  const body = modal.body?.trim() || t('studio.explainBenefit')
  const button = modal.button?.trim() || t('studio.done')

  if (kind === 'textModal') {
    return (
      <Centered editable={editable} onSelect={editor?.onSelect}>
        <ModalChrome editor={editor}>
          <div className="rounded-2xl p-7 max-w-lg text-center mx-4" style={{ background: '#14213D', color: '#fff', boxShadow: '0 20px 60px rgba(0,0,0,0.45)' }}>
            <div className="text-xl font-bold mb-2">{title}</div>
            <div className="text-sm leading-relaxed mb-5" style={{ color: 'rgba(255,255,255,0.82)' }}>{body}</div>
            <button onClick={editable ? undefined : onAdvance} className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white" style={{ background: accent }}>{button}</button>
          </div>
        </ModalChrome>
      </Centered>
    )
  }

  const media = element.media
  const embed = media?.kind === 'video' && media.url ? videoEmbedUrl(media.url) : null
  return (
    <Centered editable={editable} onSelect={editor?.onSelect}>
      <ModalChrome editor={editor}>
        <div className="rounded-2xl overflow-hidden mx-4 w-[min(100%,40rem)]" style={{ background: '#fff', boxShadow: '0 20px 60px rgba(0,0,0,0.45)' }}>
          <div className="relative" style={{ aspectRatio: '16 / 9', background: 'var(--panel-2)' }}>
          {media?.url ? (
            media.kind === 'video' ? (
              embed ? (
                // eslint-disable-next-line jsx-a11y/iframe-has-title
                <iframe src={embed} className="w-full h-full" allow="autoplay; fullscreen; picture-in-picture" />
              ) : (
                <video src={media.url} controls className="w-full h-full object-cover" />
              )
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={media.url} alt="" className="w-full h-full" style={{ objectFit: 'cover', transform: `scale(${(media.fill ?? 100) / 100})` }} />
            )
          ) : (
            <MediaPlaceholder />
          )}
        </div>
        <div className="p-6 text-center" style={{ background: accent, color: '#fff' }}>
          <div className="text-xl font-extrabold mb-1.5">{title}</div>
          <div className="text-sm mb-4" style={{ color: 'rgba(255,255,255,0.92)' }}>{body}</div>
          <button onClick={editable ? undefined : onAdvance} className="px-6 py-2.5 rounded-lg text-sm font-bold" style={{ background: '#fff', color: '#14213D' }}>{button}</button>
        </div>
        </div>
      </ModalChrome>
    </Centered>
  )
}

/** Welcome page shown over the first step until the viewer starts. */
export function IntroOverlay({
  intro,
  onStart,
  fallbackEyebrow,
  accent,
}: {
  intro: IntroCard
  onStart: () => void
  fallbackEyebrow?: string
  /** Demo-level accent for the CTA button and card accents (defaults to brand orange). */
  accent?: string
}) {
  const { t } = useTranslation()
  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center pointer-events-auto"
      style={{ background: 'rgba(6,10,18,0.55)', backdropFilter: 'blur(2px)' }}
    >
      <PageHero
        page={intro}
        fallbackEyebrow={fallbackEyebrow}
        titlePlaceholder={t('studio.welcomeTitle')}
        bodyPlaceholder={t('studio.welcomeBody')}
        accent={accent}
        button={
          <button onClick={onStart} className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white" style={{ background: accent || '#FA7A05' }}>
            {intro.buttonLabel?.trim() || t('studio.startTour')} →
          </button>
        }
      />
    </div>
  )
}

/** Closing page shown over the last step once the viewer reaches the end. */
export function ExitOverlay({
  outro,
  onReplay,
  fallbackEyebrow,
  accent,
}: {
  outro: ExitCard
  onReplay: () => void
  fallbackEyebrow?: string
  /** Demo-level accent for the CTA button and card accents (defaults to brand orange). */
  accent?: string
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
  const replayColor = isLightBg(outro.background || '#14213D') ? 'rgba(20,33,61,0.7)' : 'rgba(255,255,255,0.7)'

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center pointer-events-auto"
      style={{ background: 'rgba(6,10,18,0.6)', backdropFilter: 'blur(2px)' }}
    >
      <PageHero
        page={outro}
        fallbackEyebrow={fallbackEyebrow}
        titlePlaceholder={t('studio.exitTitle')}
        bodyPlaceholder={t('studio.exitBody')}
        accent={accent}
        button={
          <span className="flex items-center gap-3 flex-wrap">
            {ctaHref && (
              <a
                href={ctaHref}
                {...(ctaExternal ? { target: '_blank', rel: 'noreferrer' } : {})}
                className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white inline-block"
                style={{ background: accent || '#FA7A05' }}
              >
                {ctaLabel} →
              </a>
            )}
            <button onClick={onReplay} className="text-xs underline" style={{ color: replayColor }}>
              ↺ {t('studio.replay')}
            </button>
          </span>
        }
      />
    </div>
  )
}
