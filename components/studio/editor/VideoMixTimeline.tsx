'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { DemoStep, StepElement } from '@/lib/studio/types'
import {
  MIN_CLIP_LEN,
  SPEEDS,
  clipLen,
  cutClipRange,
  fmt,
  splitClipStep,
  trimClipIn,
  trimClipOut,
  trimClipToRange,
} from '@/lib/studio/clip-ops'
import { startPointerDrag } from './trackDrag'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const r1 = (n: number) => Math.round(n * 10) / 10

/** Ruler tick spacings (seconds); the smallest one ≥ 64px at the current zoom
 *  wins. Whole seconds only — labels render through the m:ss formatter. */
const TICK_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300]
const MAX_ZOOM = 32

export interface VideoMixTimelineProps {
  step: DemoStep
  isClip: boolean
  /** Full source recording length (seconds) — lets the trim handles extend the
   *  clip beyond its current range. `null` → no outward expansion past `out`. */
  sourceDur: number | null
  /** Playhead, seconds from the clip's trim-in. */
  current: number
  title: string
  selectedElementId: string | null
  onSeek: (clipT: number) => void
  onSelectElement: (id: string | null) => void
  onPatchElement: (id: string, patch: Partial<StepElement>) => void
  /** Optional: called once when a trim-handle drag starts. (History snapshots
   *  are handled by the editor's doc-history coalescer, not this callback.) */
  onTrimStart?: () => void
  /** Live-applied trim during a handle drag; `side` lets the editor scrub-preview
   *  the moving edge. */
  onTrim: (next: DemoStep, side: 'in' | 'out') => void
  /** Replace the active step with `replacement` (split/cut/trim-to-selection);
   *  `selectOffset` picks which of them becomes active. */
  onApplyEdit: (replacement: DemoStep[], selectOffset: number) => void
  onDeleteStep: () => void
  onSetSpeed: (speed: number) => void
}

/**
 * The Video Mix timeline dock: a toolbar (split / trim / speed / delete / zoom),
 * a ruler, the clip track and the element-timing track.
 *
 * Coordinate model: for clip steps the horizontal domain is **source time**
 * `[0, sourceDur]` — the trimmed range renders as the striped region and the
 * rest of the recording shows dimmed on either side, so the edge handles can
 * both shorten and extend the clip. Stills use `[0, hold]` with no editing.
 */
export default function VideoMixTimeline({
  step,
  isClip,
  sourceDur,
  current,
  title,
  selectedElementId,
  onSeek,
  onSelectElement,
  onPatchElement,
  onTrimStart,
  onTrim,
  onApplyEdit,
  onDeleteStep,
  onSetSpeed,
}: VideoMixTimelineProps) {
  const { t } = useTranslation()
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const innerRef = useRef<HTMLDivElement | null>(null)
  // zoom 1 = the whole source fits the dock; >1 stretches the track horizontally.
  const [zoom, setZoom] = useState(1)
  const [baseW, setBaseW] = useState(800)
  // Drag-selected range on the clip track, seconds relative to trim-in.
  const [selection, setSelection] = useState<{ start: number; end: number } | null>(null)
  const [speedOpen, setSpeedOpen] = useState(false)
  const pendingScroll = useRef<{ frac: number; viewportX: number | null } | null>(null)

  const len = clipLen(step)
  const inT = isClip ? (step.clip?.in ?? 0) : 0
  const out = isClip ? (step.clip?.out ?? 30) : len
  const dur = isClip ? Math.max(sourceDur ?? 0, out) : Math.max(len, 0.1)
  const speed = step.clip?.speed ?? 1
  const playT = inT + clamp(current, 0, len)

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setBaseW(el.clientWidth || 800))
    ro.observe(el)
    setBaseW(el.clientWidth || 800)
    return () => ro.disconnect()
  }, [])

  // Scroll so that `frac` of the track sits at `viewportX` (null = centered).
  const applyPendingScroll = useCallback(() => {
    const p = pendingScroll.current
    const scroller = scrollerRef.current
    const inner = innerRef.current
    if (!p || !scroller || !inner) return
    pendingScroll.current = null
    const srect = scroller.getBoundingClientRect()
    const irect = inner.getBoundingClientRect()
    const targetX = p.viewportX ?? srect.width / 2
    const nowX = irect.left - srect.left + p.frac * irect.width
    scroller.scrollLeft += nowX - targetX
  }, [])

  // New step → fit its clip (≈30% source context around it) and center it.
  useEffect(() => {
    setSelection(null)
    setSpeedOpen(false)
    if (!isClip) { setZoom(1); return }
    const span = Math.max(out - inT, MIN_CLIP_LEN)
    const z = clamp(dur / (span * 1.3), 1, MAX_ZOOM)
    pendingScroll.current = { frac: (inT + span / 2) / dur, viewportX: null }
    setZoom((prev) => {
      if (Math.abs(prev - z) < 0.001) {
        requestAnimationFrame(applyPendingScroll) // same zoom → no re-render pass
        return prev
      }
      return z
    })
    // Refit only when the step (or the async-loaded source length) changes — not on every trim.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.id, isClip, sourceDur])

  useLayoutEffect(() => {
    applyPendingScroll()
  }, [zoom, applyPendingScroll])

  const zoomTo = (nz: number) => {
    const z = clamp(nz, 1, MAX_ZOOM)
    if (z === zoom) return
    const scroller = scrollerRef.current
    const inner = innerRef.current
    if (scroller && inner) {
      const srect = scroller.getBoundingClientRect()
      const irect = inner.getBoundingClientRect()
      const phX = irect.left - srect.left + (playT / dur) * irect.width
      pendingScroll.current = { frac: playT / dur, viewportX: phX >= 0 && phX <= srect.width ? phX : null }
    }
    setZoom(z)
  }

  /** Absolute source seconds under a pointer position. */
  const toSec = useCallback(
    (clientX: number): number => {
      const inner = innerRef.current
      if (!inner) return 0
      const rect = inner.getBoundingClientRect()
      return clamp(((clientX - rect.left) / (rect.width || 1)) * dur, 0, dur)
    },
    [dur],
  )

  // ── interactions ───────────────────────────────────────────────────────────
  const startTrimDrag = (e: React.PointerEvent, side: 'in' | 'out') => {
    if (!isClip) return
    e.preventDefault()
    e.stopPropagation()
    setSelection(null)
    const snap = step // trim is always derived from the drag-start snapshot
    const snapIn = snap.clip?.in ?? 0
    const snapOut = snap.clip?.out ?? 30
    onTrimStart?.()
    startPointerDrag(e, {
      onMove: (ev) => {
        const tSec = toSec(ev.clientX)
        if (side === 'in') onTrim(trimClipIn(snap, clamp(tSec, 0, snapOut - MIN_CLIP_LEN)), 'in')
        else onTrim(trimClipOut(snap, clamp(tSec, snapIn + MIN_CLIP_LEN, dur)), 'out')
      },
    })
  }

  // Click = seek; drag ≥4px = select a range (consumed by Trim / the trash button).
  const onTrackPointerDown = (e: React.PointerEvent) => {
    if (!isClip || e.button !== 0) return
    const t0 = clamp(toSec(e.clientX), inT, out)
    startPointerDrag(e, {
      threshold: 4,
      onMove: (ev) => {
        const t1 = clamp(toSec(ev.clientX), inT, out)
        setSelection({ start: r1(Math.min(t0, t1) - inT), end: r1(Math.max(t0, t1) - inT) })
      },
      onEnd: (_ev, moved) => {
        if (!moved) {
          setSelection(null)
          onSeek(clamp(t0 - inT, 0, len))
        }
      },
    })
  }

  // Drag the timing pill: body → move (`at`), right edge → resize (`duration`).
  const startPillDrag = (e: React.PointerEvent, el: StepElement, mode: 'move' | 'resize') => {
    e.preventDefault()
    e.stopPropagation()
    onSelectElement(el.id)
    const startX = e.clientX
    const startAt = el.at ?? 0
    const startDur = el.duration ?? Math.max(0.5, len - startAt)
    startPointerDrag(e, {
      onMove: (ev) => {
        const rect = innerRef.current?.getBoundingClientRect()
        if (!rect) return
        const dSec = ((ev.clientX - startX) / (rect.width || 1)) * dur
        if (mode === 'move') {
          onPatchElement(el.id, { at: r1(clamp(startAt + dSec, 0, Math.max(0, len - startDur))), duration: r1(startDur) })
        } else {
          onPatchElement(el.id, { at: r1(startAt), duration: r1(clamp(startDur + dSec, 0.3, len - startAt)) })
        }
      },
    })
  }

  useEffect(() => {
    if (!selection) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelection(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selection])

  // ── toolbar actions ────────────────────────────────────────────────────────
  const canSplit = isClip && current >= MIN_CLIP_LEN && len - current >= MIN_CLIP_LEN
  const doSplit = () => {
    const r = splitClipStep(step, inT + current)
    if (!r) return
    setSelection(null)
    onApplyEdit([r.left, r.right], 1)
  }

  const canTrimSel = isClip && !!selection && selection.end - selection.start >= MIN_CLIP_LEN
  const doTrimSel = () => {
    if (!selection) return
    const r = trimClipToRange(step, inT + selection.start, inT + selection.end)
    if (!r) return
    setSelection(null)
    onApplyEdit([r], 0)
  }

  // Selection spanning (almost) the whole clip = the user means "delete the step".
  const selWhole = !!selection && selection.start <= 0.1 && selection.end >= len - 0.1
  const doDelete = () => {
    if (isClip && selection && !selWhole) {
      const r = cutClipRange(step, inT + selection.start, inT + selection.end)
      setSelection(null)
      if (r) onApplyEdit(r, r.length > 1 ? 1 : 0)
      return
    }
    setSelection(null)
    onDeleteStep()
  }

  const tickStep = TICK_STEPS.find((s) => (s / dur) * (baseW * zoom) >= 64) ?? TICK_STEPS[TICK_STEPS.length - 1]
  const ticks: number[] = []
  for (let tt = 0; tt <= dur - tickStep * 0.35; tt += tickStep) ticks.push(r1(tt))
  ticks.push(r1(dur))

  const cutSelection = isClip && !!selection && !selWhole

  return (
    <div className="shrink-0 flex flex-col" style={{ height: 176, background: 'var(--panel)', borderTop: '1px solid var(--border)' }}>
      {/* Toolbar */}
      <div className="flex items-center gap-1.5 px-4 shrink-0" style={{ height: 46, borderBottom: '1px solid var(--border)' }}>
        <span className="truncate" style={{ maxWidth: 220, fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>
          {t('studio.vmTimeline')} · {title}
        </span>
        <span className="shrink-0 mx-1.5" style={{ width: 1, height: 22, background: 'var(--border)' }} />
        <TlBtn onClick={doSplit} disabled={!canSplit} title={canSplit ? t('studio.vmSplit') : t('studio.vmSplitEdgeHint')}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 4v16M3 8l5 4-5 4M21 8l-5 4 5 4" /></svg>
        </TlBtn>
        <TlBtn onClick={doTrimSel} disabled={!canTrimSel} title={canTrimSel ? t('studio.vmTrimToSelection') : t('studio.vmTrimNeedsSelection')}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4 8.1 15.9M14.5 14.5 20 20" /></svg>
        </TlBtn>
        <span className="relative shrink-0">
          <TlBtn onClick={() => setSpeedOpen((o) => !o)} disabled={!isClip} title={t('studio.vmSpeed')} wide>
            <span className="font-mono" style={{ fontSize: 12, fontWeight: 700 }}>{speed}×</span>
          </TlBtn>
          {speedOpen && (
            <>
              <div className="fixed inset-0" style={{ zIndex: 50 }} onClick={() => setSpeedOpen(false)} />
              <div
                className="absolute left-0 flex gap-1.5 p-1.5 rounded-xl"
                style={{ top: 'calc(100% + 6px)', zIndex: 60, background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-lg)' }}
              >
                {SPEEDS.map((sp) => {
                  const on = speed === sp
                  return (
                    <button
                      key={sp}
                      onClick={() => { onSetSpeed(sp); setSpeedOpen(false) }}
                      className="font-mono"
                      style={{ fontSize: 12, fontWeight: 700, padding: '6px 11px', borderRadius: 8, border: `1.5px solid ${on ? 'var(--primary)' : 'var(--border)'}`, background: on ? 'var(--primary-softer)' : 'transparent', color: on ? 'var(--primary-ink)' : 'var(--text-muted)', whiteSpace: 'nowrap' }}
                    >
                      {sp}×
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </span>
        <TlBtn onClick={doDelete} title={cutSelection ? t('studio.vmCutRange') : t('studio.vmDeleteStep')}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
        </TlBtn>
        <div className="flex-1" />
        <span className="font-mono shrink-0" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {isClip ? `${fmt(clamp(current, 0, len))} / ${fmt(len)}` : fmt(len)}
        </span>
        <TlBtn onClick={() => zoomTo(zoom / 1.5)} disabled={!isClip || zoom <= 1} title={t('studio.vmZoomOut')}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14" /></svg>
        </TlBtn>
        <TlBtn onClick={() => zoomTo(zoom * 1.5)} disabled={!isClip || zoom >= MAX_ZOOM} title={t('studio.vmZoomIn')}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg>
        </TlBtn>
      </div>

      {/* Tracks */}
      <div ref={scrollerRef} className="flex-1 overflow-x-auto overflow-y-hidden" style={{ padding: '8px 16px 6px' }}>
        <div ref={innerRef} className="relative h-full" style={{ width: `${zoom * 100}%`, minWidth: '100%' }}>
          {/* Ruler */}
          <div className="relative" style={{ height: 15 }}>
            {ticks.map((tt, i) => {
              const inside = !isClip || (tt >= inT - 0.01 && tt <= out + 0.01)
              return (
                <span
                  key={`${tt}-${i}`}
                  className="absolute font-mono select-none"
                  style={{
                    left: `${(tt / dur) * 100}%`,
                    top: 0,
                    fontSize: 10,
                    color: 'var(--text-dim)',
                    opacity: inside ? 1 : 0.45,
                    transform: i === 0 ? 'none' : i === ticks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)',
                  }}
                >
                  {fmt(tt)}
                </span>
              )
            })}
          </div>

          {/* Clip track */}
          <div
            className="relative mt-1.5"
            onPointerDown={onTrackPointerDown}
            title={isClip ? t('studio.vmSelectHint') : undefined}
            style={{ height: 42, borderRadius: 9, background: 'var(--surface)', border: '1px solid var(--border)', cursor: isClip ? 'pointer' : 'default', touchAction: 'none' }}
          >
            {/* trimmed clip region (striped); the rest of the source stays dimmed */}
            <div
              className="absolute"
              style={{
                top: 0,
                bottom: 0,
                left: `${(inT / dur) * 100}%`,
                width: `${(Math.max(out - inT, 0.01) / dur) * 100}%`,
                borderRadius: 6,
                background: 'repeating-linear-gradient(90deg, var(--surface-hover) 0 10px, transparent 10px 13px)',
                boxShadow: isClip ? 'inset 0 0 0 1px var(--border)' : 'none',
              }}
            />
            {/* selection */}
            {isClip && selection && (
              <div
                className="absolute pointer-events-none"
                style={{
                  top: 0,
                  bottom: 0,
                  left: `${((inT + selection.start) / dur) * 100}%`,
                  width: `${(Math.max(selection.end - selection.start, 0.01) / dur) * 100}%`,
                  background: 'var(--primary-soft)',
                  borderLeft: '1.5px solid var(--primary)',
                  borderRight: '1.5px solid var(--primary)',
                }}
              />
            )}
            {/* trim handles */}
            {isClip && (
              <>
                <span
                  onPointerDown={(e) => startTrimDrag(e, 'in')}
                  title={t('studio.vmTrimHandleHint')}
                  className="absolute z-10"
                  style={{ left: `${(inT / dur) * 100}%`, top: '50%', transform: 'translate(-50%, -50%)', width: 7, height: 26, borderRadius: 4, background: 'var(--primary)', cursor: 'ew-resize', touchAction: 'none' }}
                />
                <span
                  onPointerDown={(e) => startTrimDrag(e, 'out')}
                  title={t('studio.vmTrimHandleHint')}
                  className="absolute z-10"
                  style={{ left: `${(out / dur) * 100}%`, top: '50%', transform: 'translate(-50%, -50%)', width: 7, height: 26, borderRadius: 4, background: 'var(--primary)', cursor: 'ew-resize', touchAction: 'none' }}
                />
              </>
            )}
          </div>

          {/* Element timing track */}
          <div className="relative mt-2" style={{ height: 26 }}>
            {isClip && step.hotspots.filter((el) => el.at != null || el.duration != null).map((el) => {
              const sel = el.id === selectedElementId
              const at = el.at ?? 0
              const durEl = el.duration ?? Math.max(0.5, len - at)
              return (
                <div
                  key={el.id}
                  onPointerDown={(e) => startPillDrag(e, el, 'move')}
                  title={t('studio.vmTimingDragHint')}
                  className="absolute top-0 bottom-0 flex items-center pl-2 pr-3 overflow-hidden whitespace-nowrap select-none"
                  style={{
                    left: `${Math.min(99, ((inT + at) / dur) * 100)}%`,
                    width: `${Math.max(0.8, (durEl / dur) * 100)}%`,
                    borderRadius: 7,
                    fontSize: 10.5,
                    fontWeight: 700,
                    background: sel ? 'var(--primary)' : 'var(--surface-hover)',
                    color: sel ? '#fff' : 'var(--text-muted)',
                    border: sel ? 'none' : '1px solid var(--border)',
                    boxShadow: sel ? 'var(--sh-primary)' : 'none',
                    cursor: 'grab',
                    touchAction: 'none',
                  }}
                >
                  <span className="truncate">{el.label || el.modal?.title || t('studio.element')}</span>
                  <span
                    onPointerDown={(e) => startPillDrag(e, el, 'resize')}
                    className="absolute top-0 bottom-0 right-0"
                    style={{ width: 12, cursor: 'ew-resize', borderTopRightRadius: 7, borderBottomRightRadius: 7, background: sel ? 'rgba(255,255,255,0.35)' : 'var(--border)' }}
                  />
                </div>
              )
            })}
            {isClip && !step.hotspots.some((el) => el.at != null || el.duration != null) && (
              <span className="absolute inset-0 flex items-center" style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                {t('studio.vmNoTimedElements')}
              </span>
            )}
          </div>

          {/* Playhead */}
          {isClip && (
            <div className="absolute pointer-events-none" style={{ left: `${(playT / dur) * 100}%`, top: 13, height: 48, width: 2, marginLeft: -1, background: 'var(--primary)', zIndex: 15 }}>
              <span className="absolute" style={{ top: -1, left: '50%', transform: 'translateX(-50%)', width: 9, height: 9, borderRadius: 3, background: 'var(--primary)' }} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function TlBtn({ onClick, title, disabled, wide, children }: { onClick: () => void; title: string; disabled?: boolean; wide?: boolean; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={title}
      disabled={disabled}
      className="grid place-items-center shrink-0 disabled:opacity-45"
      style={{ minWidth: 34, height: 34, padding: wide ? '0 9px' : 0, borderRadius: 9, border: '1px solid var(--border)', background: 'var(--panel)', color: 'var(--text-muted)' }}
      onMouseEnter={(e) => { if (!disabled) { e.currentTarget.style.background = 'var(--surface-hover)'; e.currentTarget.style.color = 'var(--text)' } }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--panel)'; e.currentTarget.style.color = 'var(--text-muted)' }}
    >
      {children}
    </button>
  )
}
