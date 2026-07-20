// Shared geometry for the hotspot dot + callout card. Pure helpers (no React
// components) so the player, the editor canvas and the position picker all
// compute identical anchors and offsets.

import type { CardPlacement } from './types'

export type CardSide = 'top' | 'bottom' | 'left' | 'right'
export type CardAlign = 'start' | 'center' | 'end'

/** Diameter of the big hotspot dot, px (overlay layer — constant under zoom). */
export const DOT_SIZE = 26
/** Visible gap between the dot's edge and the card's edge, px. */
export const DOT_GAP = 12
/** Dot centre → card edge, px. */
export const CARD_OFFSET = DOT_SIZE / 2 + DOT_GAP
/** Anchor → card edge when no dot renders (tooltips), px. */
export const EDGE_GAP = 12
/** Regions smaller than this (normalized max side) are click-points: the dot
 *  centres on them and the spotlight brackets are suppressed. */
export const POINT_REGION = 0.035

/** Distance from the card's leading edge to the tail centre for start/end
 *  alignment, px. The cross-axis card offset mirrors it so the tail always
 *  points at the dot. */
const TAIL_INSET = 22

/** Fraction along the region edge where the dot rides, per alignment
 *  (inset from the corners so it clears the spotlight brackets). */
export const EDGE_T: Record<CardAlign, number> = { start: 0.15, center: 0.5, end: 0.85 }

/** Pick the side with the most free room around the anchor (prefer vertical). */
export function cardSide(ax: number, ay: number): CardSide {
  const space = { top: ay, bottom: 1 - ay, left: ax, right: 1 - ax }
  const vertical: CardSide = space.bottom >= space.top ? 'bottom' : 'top'
  const horizontal: CardSide = space.right >= space.left ? 'right' : 'left'
  return space[horizontal] > space[vertical] * 1.5 ? horizontal : vertical
}

/** Split an explicit placement into its side and alignment. */
export function splitPlacement(p: Exclude<CardPlacement, 'auto'>): { side: CardSide; align: CardAlign } {
  const [side, align] = p.split('-') as [CardSide, CardAlign | undefined]
  return { side, align: align ?? 'center' }
}

/** Resolve a stored placement (or absence) against the projected anchor. */
export function resolvePlacement(
  placement: CardPlacement | undefined,
  ax: number,
  ay: number,
): { side: CardSide; align: CardAlign } {
  if (!placement || placement === 'auto') return { side: cardSide(ax, ay), align: 'center' }
  return splitPlacement(placement)
}

export function isPointRegion(el: { w: number; h: number }): boolean {
  return Math.max(el.w, el.h) <= POINT_REGION
}

/**
 * Placement equivalent of a manually-dragged card: which region edge faces the
 * card point `(px, py)` (dominant axis, normalized by the region half-extents
 * so wide regions don't over-favour left/right), and the nearest alignment
 * stop of the point's projection onto that edge. Pure geometry — the editor
 * renders dots for unselected elements with no card mounted, so this must not
 * depend on measured card sizes.
 */
export function manualDotPlacement(
  el: { x: number; y: number; w: number; h: number },
  px: number,
  py: number,
): { side: CardSide; align: CardAlign } {
  const nx = (px - (el.x + el.w / 2)) / Math.max(el.w / 2, 1e-6)
  const ny = (py - (el.y + el.h / 2)) / Math.max(el.h / 2, 1e-6)
  const side: CardSide = Math.abs(nx) >= Math.abs(ny) ? (nx >= 0 ? 'right' : 'left') : (ny >= 0 ? 'bottom' : 'top')
  const t =
    side === 'top' || side === 'bottom'
      ? Math.min(Math.max((px - el.x) / Math.max(el.w, 1e-6), 0), 1)
      : Math.min(Math.max((py - el.y) / Math.max(el.h, 1e-6), 0), 1)
  const align = (Object.keys(EDGE_T) as CardAlign[]).reduce((best, a) =>
    Math.abs(EDGE_T[a] - t) < Math.abs(EDGE_T[best] - t) ? a : best,
  )
  return { side, align }
}

/**
 * The next placement clockwise (top → right → bottom → left), preserving the
 * alignment. `autoSide` seeds the rotation when the card is on auto placement
 * or was dragged by hand (rotating snaps it back onto the ring).
 */
export function rotatePlacement(placement: CardPlacement | undefined, autoSide: CardSide): CardPlacement {
  const order: CardSide[] = ['top', 'right', 'bottom', 'left']
  const { side, align } =
    !placement || placement === 'auto'
      ? { side: autoSide, align: 'center' as CardAlign }
      : splitPlacement(placement)
  const next = order[(order.indexOf(side) + 1) % 4]
  return align === 'center' ? next : (`${next}-${align}` as CardPlacement)
}

/**
 * Where the hotspot dot sits, in image space (normalized 0..1): on the region
 * edge facing the card, at the alignment fraction — or the region centre for
 * click-point regions.
 */
export function dotAnchor(
  el: { x: number; y: number; w: number; h: number },
  side: CardSide,
  align: CardAlign,
): { x: number; y: number } {
  if (isPointRegion(el)) return { x: el.x + el.w / 2, y: el.y + el.h / 2 }
  const t = EDGE_T[align]
  switch (side) {
    case 'top': return { x: el.x + el.w * t, y: el.y }
    case 'bottom': return { x: el.x + el.w * t, y: el.y + el.h }
    case 'left': return { x: el.x, y: el.y + el.h * t }
    case 'right': return { x: el.x + el.w, y: el.y + el.h * t }
  }
}

/**
 * CSS transform that offsets the card from its anchor point (the dot centre)
 * to the given side, aligned so the tail lands on the dot.
 */
export function cardTransform(side: CardSide, align: CardAlign, offsetPx: number): string {
  const cross =
    align === 'start' ? `-${TAIL_INSET}px` : align === 'end' ? `calc(-100% + ${TAIL_INSET}px)` : '-50%'
  switch (side) {
    case 'bottom': return `translate(${cross}, ${offsetPx}px)`
    case 'top': return `translate(${cross}, calc(-100% - ${offsetPx}px))`
    case 'right': return `translate(${offsetPx}px, ${cross})`
    case 'left': return `translate(calc(-100% - ${offsetPx}px), ${cross})`
  }
}
