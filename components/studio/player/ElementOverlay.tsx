'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ArrowDir, ArrowLook, StepElement, IntroCard, ExitCard, DemoStyle, ElementCard, ElementMedia, ElementModal, CtaConfig, CardTextSize, SectionMeta } from '@/lib/studio/types'
import { elementKind, isRegionElement, kindFromFile } from '@/lib/studio/types'
import type { CardAlign, CardSide } from '@/lib/studio/placement'
import { CARD_OFFSET, DOT_SIZE, EDGE_GAP, cardTransform, isPointRegion, resolvePlacement, rotatePlacement } from '@/lib/studio/placement'
import { videoEmbedUrl } from '@/lib/studio/item-thumb'
import ButtonOptionsPopover from '@/components/studio/editor/ButtonOptionsPopover'
import FormattedText from '@/components/studio/FormattedText'
import { textFormatStyle } from '@/lib/studio/text-format'
import PageHero, { isLightBg } from './PageHero'

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)

/** Tint a hex colour to an rgba() string; falls back to brand orange. */
export function rgba(hex: string | undefined, alpha: number): string {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex ?? '')
  if (!m) return `rgba(250,122,5,${alpha})`
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16))
  return `rgba(${r},${g},${b},${alpha})`
}

// videoEmbedUrl lives in lib/studio/item-thumb (PageHero needs it too, and this
// module imports PageHero — importing back from here would be a cycle).
export { videoEmbedUrl }

/**
 * Resolved inline style for a configurable CTA button. `base` carries the
 * button's built-in look (per surface); the config overrides selectively.
 */
export function ctaStyle(
  cta: CtaConfig | undefined,
  base: { background: string; color: string; size?: number },
): React.CSSProperties {
  return {
    background: cta?.background || base.background,
    color: cta?.color || base.color,
    fontSize: cta?.size ?? base.size ?? 14,
    fontWeight: (cta?.bold ?? true) ? 700 : 500,
  }
}

/**
 * Title/body classes + default card width per text size. 'small' is the
 * historical 14/12px look; the max-width steps with the font so the line
 * length stays roughly constant across sizes.
 */
const CARD_TEXT_SIZES: Record<CardTextSize, { title: string; body: string; maxW: number; titlePx: number; bodyPx: number }> = {
  small: { title: 'text-sm', body: 'text-xs', maxW: 260, titlePx: 14, bodyPx: 12 },
  medium: { title: 'text-base', body: 'text-sm', maxW: 300, titlePx: 16, bodyPx: 14 },
  large: { title: 'text-lg', body: 'text-base', maxW: 340, titlePx: 18, bodyPx: 16 },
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
export function Beacon({ element, onAdvance, onNavigate, onResume, demoStyle, stageAspect, onHoverChange }: { element: StepElement; onAdvance: () => void; onNavigate?: (target: string) => void; /** Pause-video gate escape: dismiss the element and resume the clip. */ onResume?: () => void; demoStyle?: DemoStyle | null; stageAspect?: number; onHoverChange?: (hovering: boolean) => void }) {
  if (!isRegionElement(element)) return null
  // Free-roam (Clone Mode): a target jumps to that step; then the original
  // click-to-advance behaviour; then the Pause-video resume fallback.
  const onClick = element.target && onNavigate ? () => onNavigate(element.target!) : element.clickAdvance ? onAdvance : onResume
  const clickable = !!onClick
  // Per-element style wins; else the demo default; else brand orange.
  const accent = element.color || demoStyle?.color || '#FA7A05'
  const kind = elementKind(element)

  // Region elements render alike here: the card — and, for hotspots, the big
  // dot — live in the non-zoomed overlay layer; this (zoomed) layer carries the
  // toggleable spotlight brackets (arrows render their graphic instead), the
  // backdrop dim and the invisible click/hover region. Point-region bracket
  // suppression is hotspot-only: a tiny tooltip has no dot, so its brackets
  // must stay.
  const spotlightOn = kind !== 'arrow' && (element.spotlight ?? true) && !(kind === 'hotspot' && isPointRegion(element))
  return (
    <>
      {element.backdrop === true && <BackdropCutout x={element.x} y={element.y} w={element.w} h={element.h} />}
      <div
        className="absolute"
        onClick={onClick}
        onMouseEnter={onHoverChange ? () => onHoverChange(true) : undefined}
        onMouseLeave={onHoverChange ? () => onHoverChange(false) : undefined}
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
        {kind === 'arrow' && (
          <ArrowGraphic
            w={element.w}
            h={element.h}
            dir={element.arrowDir ?? 'se'}
            curved={element.arrowStyle === 'curved'}
            accent={accent}
            aspect={stageAspect}
            look={element.arrowLook}
          />
        )}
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

/**
 * The Arrow element's graphic: shaft along the bbox diagonal tail→head plus a
 * filled head. The viewBox uses SQUARE units (x scaled by the stage aspect) so
 * `preserveAspectRatio="none"` introduces no distortion and the atan2 head
 * math stays valid at any bbox shape or zoom.
 */
export function ArrowGraphic({
  w,
  h,
  dir,
  curved,
  accent,
  aspect = 16 / 9,
  look = 'solid',
}: {
  /** Element bbox, normalized 0..1. */
  w: number
  h: number
  dir: ArrowDir
  curved?: boolean
  accent: string
  /** Stage image_width / image_height. */
  aspect?: number
  look?: ArrowLook
}) {
  const vw = Math.max(w * aspect, 0.004) * 100
  const vh = Math.max(h, 0.004) * 100
  const head = { nw: { x: 0, y: 0 }, ne: { x: vw, y: 0 }, sw: { x: 0, y: vh }, se: { x: vw, y: vh } }[dir]
  const tail = { x: vw - head.x, y: vh - head.y }
  const diag = Math.hypot(vw, vh)
  const stroke = Math.min(Math.max(diag * 0.035, 0.8), 3)
  const headLen = Math.min(Math.max(diag * 0.18, 2.4), 11)
  // Curved: quadratic Bézier, control = midpoint pushed perpendicular.
  const mx = (tail.x + head.x) / 2
  const my = (tail.y + head.y) / 2
  const nx = -(head.y - tail.y) / diag
  const ny = (head.x - tail.x) / diag
  const bend = curved ? diag * 0.18 : 0
  const cx = mx + nx * bend
  const cy = my + ny * bend
  // Head angle from the shaft's end tangent (the control point when curved).
  const ang = Math.atan2(head.y - (curved ? cy : tail.y), head.x - (curved ? cx : tail.x))
  const wing = Math.PI / 6.5
  const p1 = { x: head.x - headLen * Math.cos(ang - wing), y: head.y - headLen * Math.sin(ang - wing) }
  const p2 = { x: head.x - headLen * Math.cos(ang + wing), y: head.y - headLen * Math.sin(ang + wing) }
  // Shaft stops short of the tip so the round cap never pokes past the head.
  const bx = head.x - headLen * 0.72 * Math.cos(ang)
  const by = head.y - headLen * 0.72 * Math.sin(ang)
  const d = curved ? `M ${tail.x} ${tail.y} Q ${cx} ${cy} ${bx} ${by}` : `M ${tail.x} ${tail.y} L ${bx} ${by}`
  // Draw-in runs once on mount — remount (step entry, key change) replays it.
  const drawIn = look === 'draw'
  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      preserveAspectRatio="none"
      aria-hidden
      className="absolute inset-0 w-full h-full"
      style={{
        overflow: 'visible',
        pointerEvents: 'none',
        filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.35))',
        animation: look === 'pulse' ? 'ds-arrow-pulse 1.6s ease-in-out infinite' : undefined,
      }}
    >
      <path
        d={d}
        fill="none"
        stroke={accent}
        strokeWidth={stroke}
        strokeLinecap="round"
        pathLength={drawIn ? 100 : undefined}
        style={drawIn ? { strokeDasharray: 100, animation: 'ds-arrow-draw 0.7s cubic-bezier(.4,0,.2,1) both' } : undefined}
      />
      <path
        d={`M ${head.x} ${head.y} L ${p1.x} ${p1.y} L ${p2.x} ${p2.y} Z`}
        fill={look === 'hollow' ? 'none' : accent}
        stroke={look === 'hollow' ? accent : undefined}
        strokeWidth={look === 'hollow' ? stroke : undefined}
        strokeLinejoin="round"
        style={drawIn ? { animation: 'ds-arrow-head-in 0.25s ease-out 0.55s both' } : undefined}
      />
      <style jsx>{`
        @keyframes ds-arrow-pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.55; }
        }
        @keyframes ds-arrow-draw {
          from { stroke-dashoffset: 100; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes ds-arrow-head-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>
    </svg>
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
 * A card's anchor in the overlay layer: where the (optional) big dot sits and
 * which side/alignment the card hangs off — resolved once by the caller so the
 * dot, card and tail can never disagree. Tooltips pass `showDot: false`: the
 * card anchors straight to the region edge, no dot in between.
 */
export type CardAnchor = {
  /** Anchor point in overlay space (post-zoom fractions, clamped 0..1). */
  ax: number
  ay: number
  side: CardSide
  align: CardAlign
  /** Render the big hotspot dot at the anchor (tooltips pass false). */
  showDot: boolean
  accent: string
  beaconStyle: 'pulse' | 'solid' | 'outline'
  onClick?: () => void
  /** The element's region rect in overlay space, UNCLAMPED — the tail's
   *  target for dot-less manually-placed cards. */
  region?: { x: number; y: number; w: number; h: number }
}

/**
 * The callout card. Rendered in the player's NON-zoomed layer so its text stays
 * crisp; positioned from the element's post-zoom screen anchor (fractions 0..1).
 * Pulses subtly to signal it's interactive. With an `anchor` the card hangs off
 * the (optional) big dot with a gap; a measured tail always points back at the
 * dot — or, for a manually-dragged dot-less card, at the region — and cards
 * that would leave the frame are nudged back inside.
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
  demoStyle,
  anchor,
  regionHovered,
  stepIndex,
  stepTotal,
  onBack,
  onCta,
  stepIsClip,
  sections,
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
  /** Demo-level style defaults (accent, card/button colors) inherited when the
   *  element carries none of its own. */
  demoStyle?: DemoStyle | null
  /** Region elements: the dot/card anchor resolved by the caller. */
  anchor?: CardAnchor
  /** Player: true while the pointer is over the element's region (zoomed layer). */
  regionHovered?: boolean
  /** Current step (0-based) / step count, for the card's "n/total" counter. */
  stepIndex?: number
  stepTotal?: number
  /** Previous-step navigation for the card's back arrow. */
  onBack?: () => void
  /** Player: runs the Next button's CTA (falls back to onAdvance). */
  onCta?: () => void
  /** Offers "Continue video" in the button popover. */
  stepIsClip?: boolean
  sections?: SectionMeta[]
}) {
  const { t } = useTranslation()
  const cardRef = useRef<HTMLDivElement>(null)
  const [ctaOpen, setCtaOpen] = useState(false)
  const card = element.card
  const sz = CARD_TEXT_SIZES[card?.textSize ?? 'medium']

  // Hover state machine for hide-on-mouse-out: expanded while the pointer is
  // over the dot, the card or the region; a 150ms grace timer lets it travel
  // between them without a collapse flicker.
  const [expanded, setExpanded] = useState(false)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hover = useRef({ self: false, region: false })
  const syncHover = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current)
    if (hover.current.self || hover.current.region) setExpanded(true)
    else hideTimer.current = setTimeout(() => setExpanded(false), 150)
  }, [])
  useEffect(() => {
    hover.current.region = !!regionHovered
    syncHover()
  }, [regionHovered, syncHover])

  // Geometry pass: measure the card against its frame-sized offsetParent to
  // (a) nudge placement-driven cards back inside the frame and (b) aim the
  // tail at its target from wherever the card actually is — including manual
  // positions, where the tail previously vanished.
  const showDot = anchor?.showDot ?? false
  const anchorAx = anchor?.ax
  const anchorAy = anchor?.ay
  const anchorSide = anchor?.side
  const anchorAlign = anchor?.align
  const rx = anchor?.region?.x
  const ry = anchor?.region?.y
  const rw = anchor?.region?.w
  const rh = anchor?.region?.h
  const hasWidth = card?.w != null
  // While dragging in the editor the stored position must stay WYSIWYG, so the
  // nudge only applies to placement-driven cards there; the player nudges
  // manual cards too (zoom can push them off-frame).
  const skipNudge = !!editable && !!manual
  const nudgeRef = useRef({ dx: 0, dy: 0 })
  const [nudge, setNudge] = useState({ dx: 0, dy: 0 })
  const [tail, setTail] = useState<{ edge: CardSide; cross: number } | null>(null)
  useLayoutEffect(() => {
    const measure = () => {
      const cardEl = cardRef.current
      const parent = (cardEl?.offsetParent ?? null) as HTMLElement | null
      if (!cardEl || !parent) {
        setTail(null)
        return
      }
      const pr = parent.getBoundingClientRect()
      const cr = cardEl.getBoundingClientRect()
      if (!pr.width || !pr.height || !cr.width) return
      // Strip the applied nudge so the computation is fixpoint-stable.
      const base = {
        left: cr.left - pr.left - nudgeRef.current.dx,
        top: cr.top - pr.top - nudgeRef.current.dy,
        w: cr.width,
        h: cr.height,
      }
      let dx = 0
      let dy = 0
      if (!skipNudge) {
        const m = 8
        const mTop = editable ? 14 : m // keep the editor grip pill visible
        if (base.left < m) dx = m - base.left
        else if (base.left + base.w > pr.width - m) dx = pr.width - m - (base.left + base.w)
        if (base.top < mTop) dy = mTop - base.top
        else if (base.top + base.h > pr.height - m) dy = pr.height - m - (base.top + base.h)
      }
      if (dx !== nudgeRef.current.dx || dy !== nudgeRef.current.dy) {
        nudgeRef.current = { dx, dy }
        setNudge({ dx, dy })
      }
      if (anchorAx == null || anchorAy == null) {
        setTail(null)
        return
      }
      // Tail target: the dot anchor — or, for dot-less manual cards, the point
      // on the region boundary nearest the card.
      const rect = { left: base.left + dx, top: base.top + dy, w: base.w, h: base.h }
      const ccx = rect.left + rect.w / 2
      const ccy = rect.top + rect.h / 2
      let tx = anchorAx * pr.width
      let ty = anchorAy * pr.height
      if (manual && !showDot && rx != null && ry != null && rw != null && rh != null) {
        tx = Math.min(Math.max(Math.min(Math.max(ccx, rx * pr.width), (rx + rw) * pr.width), 0), pr.width)
        ty = Math.min(Math.max(Math.min(Math.max(ccy, ry * pr.height), (ry + rh) * pr.height), 0), pr.height)
      }
      // Which card edge faces the target (normalized by the half-extents).
      const vx = (tx - ccx) / Math.max(rect.w / 2, 1)
      const vy = (ty - ccy) / Math.max(rect.h / 2, 1)
      const edge: CardSide = Math.abs(vx) >= Math.abs(vy) ? (vx >= 0 ? 'right' : 'left') : (vy >= 0 ? 'bottom' : 'top')
      const cross =
        edge === 'left' || edge === 'right'
          ? Math.min(Math.max(ty - rect.top, 16), Math.max(rect.h - 16, 16))
          : Math.min(Math.max(tx - rect.left, 16), Math.max(rect.w - 16, 16))
      setTail((prev) => (prev && prev.edge === edge && Math.abs(prev.cross - cross) < 0.5 ? prev : { edge, cross }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    if (cardRef.current) ro.observe(cardRef.current)
    const parent = (cardRef.current?.offsetParent ?? null) as Element | null
    if (parent) ro.observe(parent)
    return () => ro.disconnect()
  }, [ax, ay, manual, skipNudge, editable, hasWidth, showDot, anchorAx, anchorAy, anchorSide, anchorAlign, rx, ry, rw, rh])

  // In editable mode an empty card must still render so it can be typed into.
  const hasCard = !!card && (!!editable || !!(card.title || card.body || card.showNext || card.stepNumber || card.backArrow))
  if (!showDot && !hasCard) return null

  // Side/alignment come from the caller-resolved anchor; the modal fallback
  // path (no anchor) keeps resolving the free-space side from ax/ay.
  const { side, align } = anchor ? { side: anchor.side, align: anchor.align } : resolvePlacement(card?.placement, ax, ay)
  const offset = showDot ? CARD_OFFSET : EDGE_GAP

  // Collapse (hide-on-mouse-out): player only. Hovering the dot, the card or
  // the element's region (via `regionHovered`) expands it.
  const collapsible = !!card?.hideOnMouseOut && !editable
  const collapsed = collapsible && !expanded
  const setSelfHover = (on: boolean) => {
    hover.current.self = on
    syncHover()
  }
  const hoverProps = collapsible ? { onMouseEnter: () => setSelfHover(true), onMouseLeave: () => setSelfHover(false) } : {}

  // Tooltips render as a coloured bubble (driven by the element accent) with a
  // tail pointing back at the region; hotspot/arrow cards use the demo's card
  // background (historically the neutral navy panel).
  const kind = elementKind(element)
  const accent = element.color || demoStyle?.color || '#FA7A05'
  const bubble = kind === 'tooltip' ? accent : demoStyle?.cardBg || '#14213D'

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
      {anchor?.showDot && (
        <div
          className="absolute z-20 pointer-events-auto"
          style={{ left: `${anchor.ax * 100}%`, top: `${anchor.ay * 100}%`, transform: 'translate(-50%, -50%)' }}
          onClick={anchor.onClick}
          {...hoverProps}
        >
          <BigDot accent={anchor.accent} style={anchor.beaconStyle} clickable={!!anchor.onClick} />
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
        transform: `${manual ? '' : cardTransform(side, align, offset)} translate(${nudge.dx}px, ${nudge.dy}px)`.trim(),
        width: hasWidth ? `${card.w! * 100}%` : undefined,
        maxWidth: hasWidth ? 'none' : sz.maxW,
        background: bubble,
        color: '#fff',
        animation: editable ? 'none' : 'studio-card-breathe 2.6s ease-in-out infinite',
        opacity: collapsed ? 0 : 1,
        pointerEvents: collapsed ? 'none' : 'auto',
        transition: collapsible ? 'opacity 180ms ease' : undefined,
      }}
    >
      {!card.hidePointer && tail && (
        <span
          aria-hidden
          className="absolute"
          style={{ width: 12, height: 12, background: bubble, transform: 'rotate(45deg)', ...tailPos(tail) }}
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
        <FormattedText
          value={card.title ?? ''}
          onChange={(v) => onChange?.({ title: v })}
          fmt={card.titleFmt}
          onFmt={(p) => onChange?.({ titleFmt: { ...card.titleFmt, ...p } })}
          basePx={sz.titlePx}
          placeholder={t('studio.cardTitle')}
          ariaLabel={t('studio.cardTitle')}
          className={`font-semibold ${sz.title} mb-1`}
        />
      ) : (
        card.title && <div className={`font-semibold ${sz.title} mb-1`} style={textFormatStyle(card.titleFmt, sz.titlePx)}>{card.title}</div>
      )}
      {editable ? (
        <div style={{ color: 'rgba(255,255,255,0.8)' }}>
          <FormattedText
            value={card.body ?? ''}
            onChange={(v) => onChange?.({ body: v })}
            fmt={card.bodyFmt}
            onFmt={(p) => onChange?.({ bodyFmt: { ...card.bodyFmt, ...p } })}
            basePx={sz.bodyPx}
            placeholder={t('studio.cardBody')}
            ariaLabel={t('studio.cardBody')}
            multiline
            className={`${sz.body} leading-relaxed`}
          />
        </div>
      ) : (
        card.body && <div className={`${sz.body} leading-relaxed`} style={{ color: 'rgba(255,255,255,0.8)', ...textFormatStyle(card.bodyFmt, sz.bodyPx) }}>{card.body}</div>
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
              onMouseDown={editable ? (e) => e.stopPropagation() : undefined}
              onClick={editable ? () => setCtaOpen(true) : (onCta ?? onAdvance)}
              className="ml-auto px-3 py-1.5 rounded-md"
              style={ctaStyle(
                card.cta,
                kind === 'tooltip'
                  ? { background: demoStyle?.buttonBg || '#fff', color: demoStyle?.buttonText || bubble, size: 12 }
                  : { background: demoStyle?.buttonBg || accent, color: demoStyle?.buttonText || '#fff', size: 12 },
              )}
            >
              {card.cta?.label?.trim() || `${t('studio.next')} ›`}
            </button>
          )}
        </div>
      )}
      {editable && ctaOpen && (
        <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 z-40" style={{ cursor: 'default' }}>
          <ButtonOptionsPopover
            value={card.cta}
            defaultLabel={`${t('studio.next')} ›`}
            stepIsClip={!!stepIsClip}
            sections={sections ?? []}
            onApply={(cta) => onChange?.({ cta })}
            onClose={() => setCtaOpen(false)}
          />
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

// The 12×12 rotated-square tail astride the card edge facing its target,
// centred `cross` px along that edge (measured, so it tracks manual drags,
// nudges and every placement through one code path).
function tailPos(tail: { edge: CardSide; cross: number }): React.CSSProperties {
  const main: React.CSSProperties =
    tail.edge === 'right' ? { right: -6 } : tail.edge === 'left' ? { left: -6 } : tail.edge === 'bottom' ? { bottom: -6 } : { top: -6 }
  const cross: React.CSSProperties =
    tail.edge === 'left' || tail.edge === 'right' ? { top: tail.cross - 6 } : { left: tail.cross - 6 }
  return { ...main, ...cross }
}

/** Dimmed full-step backdrop used by the modal element overlays. */
function Centered({ editable, onSelect, children }: { editable?: boolean; onSelect?: () => void; children: React.ReactNode }) {
  return (
    <div
      className={`absolute inset-0 z-30 flex items-center justify-center px-4 ${editable ? 'pointer-events-none' : 'pointer-events-auto'}`}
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

/** The "Generate with AI / Upload Manually" placeholder for an empty media
 *  modal. In the editor the upload card and the library link are live; in the
 *  player (no handlers) it renders inert, as before. */
function MediaPlaceholder({ onUpload, onLibrary, busy }: { onUpload?: () => void; onLibrary?: () => void; busy?: boolean }) {
  const { t } = useTranslation()
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  const Card = ({ icon, label, soon, onClick }: { icon: React.ReactNode; label: string; soon?: boolean; onClick?: () => void }) => (
    <button
      onMouseDown={stop}
      onClick={onClick}
      disabled={!onClick}
      className="flex-1 rounded-xl flex flex-col items-center justify-center gap-2 p-5 text-center"
      style={{ background: '#fff', border: '1px solid var(--border)', cursor: onClick ? 'pointer' : 'default' }}
    >
      <span style={{ color: 'var(--primary-ink)' }}>{icon}</span>
      <span className="text-[13px] font-semibold" style={{ color: 'var(--text)' }}>{label}</span>
      {soon && <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full" style={{ background: 'var(--surface)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>{t('studio.soon')}</span>}
    </button>
  )
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-2 p-4" style={{ background: 'var(--panel-2)' }}>
      <div className="flex items-center gap-3">
        <Card soon icon={<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="m8 13 2.5-3 3 4 2-2.5L19 17H5z" /><path d="M16 3l1 2 2 1-2 1-1 2-1-2-2-1 2-1z" /></svg>} label={t('studio.generateAi')} />
        <span className="text-[11px] font-bold px-2 py-1 rounded-full" style={{ background: 'var(--panel)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>{t('studio.orDivider')}</span>
        <Card
          icon={<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>}
          label={busy ? t('studio.uploadingStep') : t('studio.uploadManually')}
          onClick={busy ? undefined : onUpload}
        />
      </div>
      {onLibrary && (
        <button onMouseDown={stop} onClick={onLibrary} className="text-[12px] font-semibold text-center" style={{ color: 'var(--primary-ink)' }}>
          ▤ {t('studio.chooseFromLibrary')}
        </button>
      )}
    </div>
  )
}

/**
 * Centered overlay for the modal element types (media modal / text modal).
 * Shown over the step; the action button runs its CTA (the caller decides what
 * that means — the player pauses/continues/advances, the editor is inert).
 * In editable mode the title/body edit inline and the button opens the CTA
 * options popover.
 */
export function ModalView({
  element,
  onAction,
  editable,
  editor,
  demoStyle,
  onChangeModal,
  onChangeMedia,
  onUploadMedia,
  onRequestLibrary,
  stepIsClip,
  sections,
}: {
  element: StepElement
  /** Runs the button's CTA in the player; editor hosts pass a no-op. */
  onAction: () => void
  editable?: boolean
  editor?: ModalEditor
  /** Demo-level style defaults (accent, card/button colors). */
  demoStyle?: DemoStyle | null
  /** Editor: inline title/body/cta writes. */
  onChangeModal?: (patch: Partial<ElementModal>) => void
  /** Editor: media url/kind/fit/fill writes. */
  onChangeMedia?: (patch: Partial<ElementMedia>) => void
  /** Editor: upload a file, resolve to its (Library) URL. */
  onUploadMedia?: (file: File) => Promise<string>
  /** Editor: open the host's Library media picker. */
  onRequestLibrary?: () => void
  /** Offers "Continue video" in the button popover. */
  stepIsClip?: boolean
  sections?: SectionMeta[]
}) {
  const { t } = useTranslation()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [ctaOpen, setCtaOpen] = useState(false)
  const kind = elementKind(element)
  if (kind !== 'mediaModal' && kind !== 'textModal') return null
  const modal = element.modal ?? {}
  const accent = element.color || demoStyle?.color || '#FA7A05'
  const title = modal.title?.trim() || t('studio.yourTitleHere')
  const body = modal.body?.trim() || t('studio.explainBenefit')
  const buttonLabel = modal.cta?.label?.trim() || modal.button?.trim() || t('studio.done')

  const pickFile = async (file: File | undefined) => {
    if (!file || !onUploadMedia) return
    setBusy(true)
    try {
      const url = await onUploadMedia(file)
      onChangeMedia?.({ url, kind: kindFromFile(file) === 'video' ? 'video' : 'image' })
    } finally {
      setBusy(false)
    }
  }

  const ctaButton = (base: { background: string; color: string }, padding: string) => (
    <button
      onMouseDown={editable ? (e) => e.stopPropagation() : undefined}
      onClick={editable ? (e) => { e.stopPropagation(); setCtaOpen(true) } : onAction}
      className={`${padding} rounded-lg`}
      style={ctaStyle(modal.cta, base)}
    >
      {buttonLabel}
    </button>
  )
  // Sibling of the card inside ModalChrome's relative wrapper so it escapes the
  // media modal's overflow-hidden; in-flow absolute CSS inherits the editors'
  // canvas scale (never position this with getBoundingClientRect math).
  const ctaPopover = editable && ctaOpen && (
    <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 z-50">
      <ButtonOptionsPopover
        value={modal.cta}
        defaultLabel={modal.button?.trim() || t('studio.done')}
        stepIsClip={!!stepIsClip}
        sections={sections ?? []}
        onApply={(cta) => onChangeModal?.({ cta })}
        onClose={() => setCtaOpen(false)}
      />
    </div>
  )
  const editableTitle = (className: string) =>
    editable ? (
      <FormattedText
        value={modal.title ?? ''}
        onChange={(v) => onChangeModal?.({ title: v })}
        fmt={modal.titleFmt}
        onFmt={(p) => onChangeModal?.({ titleFmt: { ...modal.titleFmt, ...p } })}
        basePx={20}
        defaultAlign="center"
        placeholder={t('studio.yourTitleHere')}
        ariaLabel={t('studio.cardTitle')}
        className={className}
      />
    ) : (
      <div className={className} style={textFormatStyle(modal.titleFmt, 20)}>{title}</div>
    )
  const editableBody = (className: string, color: string) =>
    editable ? (
      <div style={{ color }}>
        <FormattedText
          value={modal.body ?? ''}
          onChange={(v) => onChangeModal?.({ body: v })}
          fmt={modal.bodyFmt}
          onFmt={(p) => onChangeModal?.({ bodyFmt: { ...modal.bodyFmt, ...p } })}
          basePx={14}
          defaultAlign="center"
          placeholder={t('studio.explainBenefit')}
          ariaLabel={t('studio.cardContent')}
          multiline
          className={className}
        />
      </div>
    ) : (
      <div className={className} style={{ color, ...textFormatStyle(modal.bodyFmt, 14) }}>{body}</div>
    )

  if (kind === 'textModal') {
    return (
      <Centered editable={editable} onSelect={editor?.onSelect}>
        <ModalChrome editor={editor}>
          <div className="rounded-2xl p-7 max-w-lg text-center" style={{ background: demoStyle?.cardBg || '#14213D', color: '#fff', boxShadow: '0 20px 60px rgba(0,0,0,0.45)' }}>
            {editableTitle('text-xl font-bold mb-2')}
            {editableBody('text-sm leading-relaxed mb-5', 'rgba(255,255,255,0.82)')}
            {ctaButton({ background: demoStyle?.buttonBg || accent, color: demoStyle?.buttonText || '#fff' }, 'px-5 py-2.5')}
          </div>
          {ctaPopover}
        </ModalChrome>
      </Centered>
    )
  }

  const media = element.media
  const fit = media?.fit ?? 'cover'
  const embed = media?.kind === 'video' && media.url ? videoEmbedUrl(media.url) : null
  return (
    <Centered editable={editable} onSelect={editor?.onSelect}>
      <ModalChrome editor={editor}>
        {/* Definite width (not `min(100%, …)`): a cyclic % here makes the intrinsic
            size fall back to the media's natural width, which blows the shrink-to-fit
            wrapper up to the full canvas and beaches the card at the far left. */}
        <div className="rounded-2xl overflow-hidden w-[40rem] max-w-full" style={{ background: '#fff', boxShadow: '0 20px 60px rgba(0,0,0,0.45)' }}>
          <div className="relative" style={{ aspectRatio: '16 / 9', background: 'var(--panel-2)' }}>
          {media?.url ? (
            media.kind === 'video' ? (
              embed ? (
                // eslint-disable-next-line jsx-a11y/iframe-has-title
                <iframe src={embed} className="w-full h-full" allow="autoplay; fullscreen; picture-in-picture" />
              ) : (
                // eslint-disable-next-line jsx-a11y/media-has-caption
                <video src={media.url} controls className={`w-full h-full ${fit === 'contain' ? 'object-contain' : 'object-cover'}`} />
              )
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={media.url} alt="" className="w-full h-full" style={{ objectFit: fit, transform: `scale(${(media.fill ?? 100) / 100})` }} />
            )
          ) : (
            <MediaPlaceholder
              onUpload={editable && onUploadMedia ? () => fileRef.current?.click() : undefined}
              onLibrary={editable ? onRequestLibrary : undefined}
              busy={busy}
            />
          )}
          {/* Quick media settings, over the media area (editor only) */}
          {editable && media?.url && (
            <div
              className="absolute top-2 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 px-2.5 py-1.5 rounded-full"
              style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-md)' }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="flex gap-0.5 p-0.5 rounded-full" style={{ background: 'var(--surface)' }}>
                {(['cover', 'contain'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => onChangeMedia?.({ fit: f })}
                    className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold"
                    style={{ background: fit === f ? 'var(--panel)' : 'transparent', color: fit === f ? 'var(--text)' : 'var(--text-muted)', boxShadow: fit === f ? 'var(--sh-sm)' : 'none' }}
                  >
                    {f === 'cover' ? t('studio.fitCover') : t('studio.fitContain')}
                  </button>
                ))}
              </div>
              {media.kind === 'image' && (
                <input
                  type="range"
                  min={50}
                  max={150}
                  value={Math.round(media.fill ?? 100)}
                  onChange={(e) => onChangeMedia?.({ fill: Number(e.target.value) })}
                  style={{ width: 70, accentColor: 'var(--primary)' }}
                  aria-label={t('studio.imageFill')}
                />
              )}
              {onUploadMedia && (
                <button onClick={() => fileRef.current?.click()} className="text-[10.5px] font-semibold whitespace-nowrap" style={{ color: 'var(--primary-ink)' }}>
                  {busy ? t('studio.uploadingStep') : t('studio.replaceMedia')}
                </button>
              )}
              {onRequestLibrary && (
                <button onClick={onRequestLibrary} className="text-[10.5px] font-semibold whitespace-nowrap" style={{ color: 'var(--primary-ink)' }}>
                  ▤ {t('studio.chooseFromLibrary')}
                </button>
              )}
            </div>
          )}
        </div>
        <div className="p-6 text-center" style={{ background: accent, color: '#fff' }}>
          {editableTitle('text-xl font-extrabold mb-1.5')}
          {editableBody('text-sm mb-4', 'rgba(255,255,255,0.92)')}
          {ctaButton({ background: demoStyle?.buttonBg || '#fff', color: demoStyle?.buttonText || '#14213D' }, 'px-6 py-2.5')}
        </div>
        </div>
        {ctaPopover}
        {editable && (
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => { pickFile(e.target.files?.[0] ?? undefined); e.target.value = '' }}
          />
        )}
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
            <span style={textFormatStyle(intro.buttonFmt, 14)}>{intro.buttonLabel?.trim() || t('studio.startTour')} →</span>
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
                <span style={textFormatStyle(cta?.labelFmt, 14)}>{ctaLabel} →</span>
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
