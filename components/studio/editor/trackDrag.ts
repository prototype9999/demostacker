import type { PointerEvent as ReactPointerEvent } from 'react'

export interface PointerDragOpts {
  /** Called for every pointer move once past `threshold`. */
  onMove: (ev: PointerEvent) => void
  /** Called on release. `moved` is false for a click that never crossed the threshold. */
  onEnd?: (ev: PointerEvent, moved: boolean) => void
  /** Pixels of travel before `onMove` starts firing (default 0 — drag immediately). */
  threshold?: number
}

/**
 * Start a pointer-capture drag from a React `pointerdown` event. Shared by the
 * timeline trim handles, the range-selection drag, the element timing pills and
 * the source capture strip — each converts `ev.clientX` to seconds against its
 * own track rect.
 */
export function startPointerDrag(e: ReactPointerEvent, opts: PointerDragOpts): void {
  const target = e.currentTarget as HTMLElement
  const startX = e.clientX
  const startY = e.clientY
  const threshold = opts.threshold ?? 0
  let moved = threshold === 0
  try { target.setPointerCapture(e.pointerId) } catch { /* unsupported */ }
  const onMove = (ev: PointerEvent) => {
    if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) >= threshold) moved = true
    if (moved) opts.onMove(ev)
  }
  const onUp = (ev: PointerEvent) => {
    target.removeEventListener('pointermove', onMove)
    target.removeEventListener('pointerup', onUp)
    try { target.releasePointerCapture(e.pointerId) } catch { /* already released */ }
    opts.onEnd?.(ev, moved)
  }
  target.addEventListener('pointermove', onMove)
  target.addEventListener('pointerup', onUp)
}
