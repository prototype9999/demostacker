'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { defaultZoomRegion, type ClipSegment, type DemoStep, type StepElement } from '@/lib/studio/types'
import {
  MIN_CLIP_LEN,
  MIN_EL_DUR,
  SPEEDS,
  addSplitAt,
  clipLen,
  deleteRange,
  deleteSegment,
  fmt,
  playedToSource,
  segmentAtPlayed,
  segmentAtSource,
  segmentSpeed,
  segmentsOf,
  setRangeSpeed,
  setRangeZoom,
  setSegmentSpeed,
  setSegmentZoom,
  sourceToPlayed,
  trimClipIn,
  trimClipOut,
} from '@/lib/studio/clip-ops'
import { startPointerDrag } from './trackDrag'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const r1 = (n: number) => Math.round(n * 10) / 10

/** Ruler tick spacings (seconds); the smallest one ≥ 64px at the current zoom
 *  wins. Whole seconds only — labels render through the m:ss formatter. */
const TICK_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300]
const MAX_ZOOM = 32

/**
 * Display-domain mapping for the track: source time with interior gaps
 * (deleted ranges) collapsed, so remaining parts join seamlessly at each cut —
 * `[0, in]` pre-source margin at true scale, then the segments back-to-back
 * (played time), then `[out, dur]` post-source margin at true scale.
 * `disp`/`undisp` convert source seconds ↔ display seconds; a pointer can
 * never land inside a collapsed gap.
 */
function makeDispMap(step: DemoStep, isClip: boolean, dur: number) {
  if (!isClip) {
    return { dispLen: Math.max(dur, 0.1), disp: (t: number) => t, undisp: (d: number) => d }
  }
  const segs = segmentsOf(step)
  const inT = segs[0].start
  const out = segs[segs.length - 1].end
  const len = clipLen(step) // played
  const gapTotal = Math.max(0, out - inT - len)
  const dispLen = Math.max(0.1, dur - gapTotal)
  const disp = (t: number) => (t <= inT ? t : t >= out ? t - gapTotal : inT + sourceToPlayed(step, t))
  const undisp = (d: number) => (d <= inT ? d : d >= out - gapTotal ? d + gapTotal : playedToSource(step, d - inT))
  return { dispLen, disp, undisp }
}

export interface VideoMixTimelineProps {
  step: DemoStep
  isClip: boolean
  /** Full source recording length (seconds) — lets the trim handles extend the
   *  clip beyond its current range. `null` → no outward expansion past `out`. */
  sourceDur: number | null
  /** Playhead, PLAYED seconds within the step (gaps excluded). */
  current: number
  title: string
  selectedElementId: string | null
  /** Selected segment ("part") — owned by the editor so the canvas zoom box
   *  and toolbars can target it too. */
  selectedSegmentId: string | null
  onSeek: (playedT: number) => void
  onSelectElement: (id: string | null) => void
  onSelectSegment: (id: string | null) => void
  onPatchElement: (id: string, patch: Partial<StepElement>) => void
  /** Live-applied trim during a handle drag; `side` lets the editor scrub-preview
   *  the moving edge. */
  onTrim: (next: DemoStep, side: 'in' | 'out') => void
  /** Replace the active step in place (split / delete range / per-part speed & zoom). */
  onEditStep: (next: DemoStep) => void
  /** Whole-clip default speed (kept in `clip.speed`; parts may override it). */
  onSetDefaultSpeed: (speed: number) => void
  /** Delete/Backspace fallback when no part or range is selected: remove the
   *  whole step (the trash button itself never does this). */
  onDeleteStep?: () => void
}

/**
 * The Video Mix timeline dock: a toolbar (split mode / speed / zoom / delete /
 * ruler zoom), a ruler, the segmented clip track and the element-timing track.
 *
 * Coordinate model: for clip steps the horizontal domain is **source time**
 * `[0, sourceDur]` — each segment ("part") renders as a striped block, deleted
 * ranges show as dimmed gaps, and the rest of the recording stays dimmed on
 * either side so the edge handles can shorten or extend the clip. The playhead
 * and element windows live in PLAYED time and are projected into source time
 * via `playedToSource`. Stills use `[0, hold]` with no editing.
 */
export default function VideoMixTimeline({
  step,
  isClip,
  sourceDur,
  current,
  title,
  selectedElementId,
  selectedSegmentId,
  onSeek,
  onSelectElement,
  onSelectSegment,
  onPatchElement,
  onTrim,
  onEditStep,
  onSetDefaultSpeed,
  onDeleteStep,
}: VideoMixTimelineProps) {
  const { t } = useTranslation()
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const innerRef = useRef<HTMLDivElement | null>(null)
  // zoom 1 = the whole source fits the dock; >1 stretches the track horizontally.
  const [zoom, setZoom] = useState(1)
  const [baseW, setBaseW] = useState(800)
  // Drag-selected range on the clip track, ABSOLUTE SOURCE seconds.
  const [selection, setSelection] = useState<{ a: number; b: number } | null>(null)
  const [speedOpen, setSpeedOpen] = useState(false)
  // Scissors mode: clicks add cut points instead of seeking.
  const [splitMode, setSplitMode] = useState(false)
  const [hoverT, setHoverT] = useState<number | null>(null)
  const pendingScroll = useRef<{ frac: number; viewportX: number | null } | null>(null)

  const len = clipLen(step) // played seconds
  const segs = segmentsOf(step)
  const inT = isClip ? segs[0].start : 0
  const out = isClip ? segs[segs.length - 1].end : len
  const dur = isClip ? Math.max(sourceDur ?? 0, out) : Math.max(len, 0.1)
  const defaultSpeed = step.clip?.speed ?? 1
  const selectedSeg = selectedSegmentId ? segs.find((s) => s.id === selectedSegmentId) ?? null : null
  // Deleted ranges collapse on screen: all geometry below works in display
  // seconds (disp/undisp map source ↔ display).
  const { dispLen, disp, undisp } = makeDispMap(step, isClip, dur)
  // Playhead in display seconds — inside the clip the display domain IS
  // in + played time.
  const playD = isClip ? inT + clamp(current, 0, len) : 0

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
    setSplitMode(false)
    setHoverT(null)
    if (!isClip) { setZoom(1); return }
    const span = Math.max(len, MIN_CLIP_LEN) // clip's display width = played time
    const z = clamp(dispLen / (span * 1.3), 1, MAX_ZOOM)
    pendingScroll.current = { frac: (inT + span / 2) / dispLen, viewportX: null }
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
      const phX = irect.left - srect.left + (playD / dispLen) * irect.width
      pendingScroll.current = { frac: playD / dispLen, viewportX: phX >= 0 && phX <= srect.width ? phX : null }
    }
    setZoom(z)
  }

  /** Absolute source seconds under a pointer position (never inside a
   *  collapsed gap — the display domain has none). */
  const toSec = useCallback(
    (clientX: number): number => {
      const inner = innerRef.current
      if (!inner) return 0
      const rect = inner.getBoundingClientRect()
      return undisp(clamp(((clientX - rect.left) / (rect.width || 1)) * dispLen, 0, dispLen))
    },
    [dispLen, undisp],
  )

  // ── interactions ───────────────────────────────────────────────────────────
  const startTrimDrag = (e: React.PointerEvent, side: 'in' | 'out') => {
    if (!isClip) return
    e.preventDefault()
    e.stopPropagation()
    setSelection(null)
    const snap = step // trim is always derived from the drag-start snapshot
    const snapSegs = segmentsOf(snap)
    const snapIn = snapSegs[0].start
    const snapOut = snapSegs[snapSegs.length - 1].end
    // Freeze the display mapping too — an inward trim that consumes a whole
    // part changes the compaction, which would shift the scale under the
    // pointer mid-drag.
    const snapMap = makeDispMap(snap, true, dur)
    startPointerDrag(e, {
      onMove: (ev) => {
        const inner = innerRef.current
        if (!inner) return
        const rect = inner.getBoundingClientRect()
        const frac = clamp((ev.clientX - rect.left) / (rect.width || 1), 0, 1)
        const tSec = snapMap.undisp(frac * snapMap.dispLen)
        if (side === 'in') onTrim(trimClipIn(snap, clamp(tSec, 0, snapOut - MIN_CLIP_LEN)), 'in')
        else onTrim(trimClipOut(snap, clamp(tSec, snapIn + MIN_CLIP_LEN, dur)), 'out')
      },
    })
  }

  // Split mode: click = add a cut point. Otherwise: click = seek + select the
  // part under the pointer; drag ≥4px = select a range.
  const onTrackPointerDown = (e: React.PointerEvent) => {
    if (!isClip || e.button !== 0) return
    if (splitMode) {
      const next = addSplitAt(step, toSec(e.clientX))
      if (next) onEditStep(next) // stay in split mode for multi-click
      return
    }
    const t0 = clamp(toSec(e.clientX), inT, out)
    startPointerDrag(e, {
      threshold: 4,
      onMove: (ev) => {
        const t1 = clamp(toSec(ev.clientX), inT, out)
        setSelection({ a: r1(Math.min(t0, t1)), b: r1(Math.max(t0, t1)) })
      },
      onEnd: (_ev, moved) => {
        if (!moved) {
          setSelection(null)
          onSelectSegment(segmentAtSource(step, t0)?.id ?? null)
          onSeek(clamp(sourceToPlayed(step, t0), 0, len))
        }
      },
    })
  }

  // Timing pill: click → select + jump the playhead to the element's moment
  // (the canvas only shows elements under the playhead); drag the body → move
  // (`at`), drag the right edge → resize (`duration`).
  const startPillDrag = (e: React.PointerEvent, el: StepElement, mode: 'move' | 'resize') => {
    e.preventDefault()
    e.stopPropagation()
    onSelectElement(el.id)
    const startAt = el.at ?? 0
    const startDur = el.duration ?? Math.max(0.5, len - startAt)
    const grabOffset = sourceToPlayed(step, toSec(e.clientX)) - startAt
    startPointerDrag(e, {
      threshold: 3,
      onMove: (ev) => {
        const p = sourceToPlayed(step, toSec(ev.clientX))
        if (mode === 'move') {
          onPatchElement(el.id, { at: r1(clamp(p - grabOffset, 0, Math.max(0, len - startDur))), duration: r1(startDur) })
        } else {
          onPatchElement(el.id, { at: r1(startAt), duration: r1(clamp(p - startAt, MIN_EL_DUR, len - startAt)) })
        }
      },
      onEnd: (_ev, moved) => {
        if (!moved) onSeek(clamp(startAt, 0, len))
      },
    })
  }

  // ── toolbar actions ────────────────────────────────────────────────────────
  const selectAfterRangeEdit = (next: DemoStep, a: number, b: number) => {
    onEditStep(next)
    onSelectSegment(segmentAtSource(next, (clamp(a, inT, out) + clamp(b, inT, out)) / 2)?.id ?? null)
    setSelection(null)
  }

  const badgeSpeed = selectedSeg ? segmentSpeed(step, selectedSeg) : segmentSpeed(step, segmentAtPlayed(step, current))
  const speedTargetLabel = selection
    ? t('studio.vmSpeedSelection')
    : selectedSeg
      ? t('studio.vmSpeedSegment')
      : t('studio.vmSpeedClip')
  const applySpeed = (sp: number) => {
    setSpeedOpen(false)
    if (selection) {
      const next = setRangeSpeed(step, selection.a, selection.b, sp)
      if (next) selectAfterRangeEdit(next, selection.a, selection.b)
    } else if (selectedSeg) {
      onEditStep(setSegmentSpeed(step, selectedSeg.id, sp))
    } else {
      onSetDefaultSpeed(sp)
    }
  }

  const canZoom = isClip && (!!selection || !!selectedSeg)
  const zoomOn = !!selectedSeg?.zoom
  const zoomTitle = !canZoom ? t('studio.vmZoomNeedsSegment') : zoomOn ? t('studio.vmSegmentZoomOff') : t('studio.vmSegmentZoom')
  const applyZoomToggle = () => {
    if (selection) {
      const next = setRangeZoom(step, selection.a, selection.b, defaultZoomRegion())
      if (next) selectAfterRangeEdit(next, selection.a, selection.b)
    } else if (selectedSeg) {
      onEditStep(setSegmentZoom(step, selectedSeg.id, selectedSeg.zoom ? undefined : defaultZoomRegion()))
    }
  }

  // Delete: range selection first, else the selected part. NEVER the step —
  // that lives on the rail cards.
  const deletion = (() => {
    if (!isClip) return { disabled: true, title: t('studio.vmDeleteNeedsTarget'), run: () => {} }
    if (selection) {
      const next = deleteRange(step, selection.a, selection.b)
      if (!next) return { disabled: true, title: t('studio.vmDeleteWholeHint'), run: () => {} }
      return {
        disabled: false,
        title: t('studio.vmDeleteRange'),
        run: () => {
          onEditStep(next)
          onSelectSegment(null)
          setSelection(null)
        },
      }
    }
    if (selectedSeg) {
      const next = deleteSegment(step, selectedSeg.id)
      if (!next) return { disabled: true, title: t('studio.vmDeleteWholeHint'), run: () => {} }
      return {
        disabled: false,
        title: t('studio.vmDeleteSegment'),
        run: () => {
          onEditStep(next)
          onSelectSegment(null)
        },
      }
    }
    return { disabled: true, title: t('studio.vmDeleteNeedsTarget'), run: () => {} }
  })()

  // Esc: split mode → range selection → part selection. S: split at playhead.
  // Delete/Backspace: same target as the trash button (element deletion is the
  // editor's job while an element is selected).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement | null
      if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.isContentEditable)) return
      if (e.key === 'Escape') {
        if (splitMode) setSplitMode(false)
        else if (selection) setSelection(null)
        else if (selectedSegmentId) onSelectSegment(null)
      } else if ((e.key === 's' || e.key === 'S') && isClip && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const next = addSplitAt(step, playedToSource(step, clamp(current, 0, len)))
        if (next) onEditStep(next)
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && isClip && !selectedElementId) {
        // Priority: selected range/part → whole step. The step fallback also
        // covers a selected part/range spanning the entire clip (its deletion
        // is refused, but removing everything IS removing the step).
        if (!deletion.disabled) {
          e.preventDefault()
          deletion.run()
        } else if (onDeleteStep) {
          e.preventDefault()
          onDeleteStep()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Ruler in display seconds — continuous across cuts (it measures the
  // visible, compacted timeline).
  const tickStep = TICK_STEPS.find((s) => (s / dispLen) * (baseW * zoom) >= 64) ?? TICK_STEPS[TICK_STEPS.length - 1]
  const ticks: number[] = []
  for (let tt = 0; tt <= dispLen - tickStep * 0.35; tt += tickStep) ticks.push(r1(tt))
  ticks.push(r1(dispLen))

  const hoverSplittable = splitMode && hoverT != null && addSplitAt(step, hoverT) != null

  return (
    <div className="shrink-0 flex flex-col" style={{ height: 176, background: 'var(--panel)', borderTop: '1px solid var(--border)' }}>
      {/* Toolbar */}
      <div className="flex items-center gap-1.5 px-4 shrink-0" style={{ height: 46, borderBottom: '1px solid var(--border)' }}>
        <span className="truncate" style={{ maxWidth: 220, fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>
          {t('studio.vmTimeline')} · {title}
        </span>
        <span className="shrink-0 mx-1.5" style={{ width: 1, height: 22, background: 'var(--border)' }} />
        <TlBtn
          onClick={() => setSplitMode((m) => !m)}
          disabled={!isClip}
          active={splitMode}
          title={splitMode ? t('studio.vmSplitModeOn') : t('studio.vmSplitMode')}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4 8.1 15.9M14.5 14.5 20 20" /></svg>
        </TlBtn>
        <span className="relative shrink-0">
          <TlBtn onClick={() => setSpeedOpen((o) => !o)} disabled={!isClip} title={t('studio.vmSpeed')} wide>
            <span className="font-mono" style={{ fontSize: 12, fontWeight: 700 }}>{badgeSpeed}×</span>
          </TlBtn>
          {speedOpen && (
            <>
              <div className="fixed inset-0" style={{ zIndex: 50 }} onClick={() => setSpeedOpen(false)} />
              <div
                className="absolute left-0 p-1.5 rounded-xl"
                style={{ top: 'calc(100% + 6px)', zIndex: 60, background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-lg)' }}
              >
                <div className="px-1 pb-1 whitespace-nowrap" style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>
                  {speedTargetLabel}
                </div>
                <div className="flex gap-1.5">
                  {SPEEDS.map((sp) => {
                    const on = badgeSpeed === sp
                    return (
                      <button
                        key={sp}
                        onClick={() => applySpeed(sp)}
                        className="font-mono"
                        style={{ fontSize: 12, fontWeight: 700, padding: '6px 11px', borderRadius: 8, border: `1.5px solid ${on ? 'var(--primary)' : 'var(--border)'}`, background: on ? 'var(--primary-softer)' : 'transparent', color: on ? 'var(--primary-ink)' : 'var(--text-muted)', whiteSpace: 'nowrap' }}
                      >
                        {sp}×
                      </button>
                    )
                  })}
                </div>
              </div>
            </>
          )}
        </span>
        <TlBtn onClick={applyZoomToggle} disabled={!canZoom} active={zoomOn} title={zoomTitle}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3M8 11h6M11 8v6" /></svg>
        </TlBtn>
        <TlBtn onClick={deletion.run} disabled={deletion.disabled} title={deletion.title}>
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
              const inside = !isClip || (tt >= inT - 0.01 && tt <= inT + len + 0.01)
              return (
                <span
                  key={`${tt}-${i}`}
                  className="absolute font-mono select-none"
                  style={{
                    left: `${(tt / dispLen) * 100}%`,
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
            onPointerMove={splitMode ? (e) => setHoverT(toSec(e.clientX)) : undefined}
            onPointerLeave={splitMode ? () => setHoverT(null) : undefined}
            title={isClip && !splitMode ? t('studio.vmSelectHint') : undefined}
            style={{ height: 42, borderRadius: 9, background: 'var(--surface)', border: '1px solid var(--border)', cursor: !isClip ? 'default' : splitMode ? 'crosshair' : 'pointer', touchAction: 'none' }}
          >
            {/* Segment blocks; ranges of [in,out] not covered by one are deleted
                material and keep the dimmed base background. */}
            {(isClip ? segs : [{ id: 'still', start: 0, end: len } as ClipSegment]).map((seg, i) => {
              const selectedBlock = isClip && seg.id === selectedSegmentId
              const blockPx = ((seg.end - seg.start) / dispLen) * baseW * zoom
              const segSpeed = segmentSpeed(step, seg)
              const showSpeed = isClip && seg.speed != null && seg.speed !== defaultSpeed
              const showZoom = isClip && !!seg.zoom
              return (
                <div
                  key={seg.id}
                  role={isClip ? 'button' : undefined}
                  aria-label={isClip ? t('studio.vmSegmentN', { n: i + 1 }) : undefined}
                  className="absolute pointer-events-none"
                  style={{
                    top: 0,
                    bottom: 0,
                    left: `${(disp(seg.start) / dispLen) * 100}%`,
                    width: `${(Math.max(seg.end - seg.start, 0.01) / dispLen) * 100}%`,
                    borderRadius: 6,
                    background: selectedBlock
                      ? 'linear-gradient(var(--primary-soft), var(--primary-soft)), repeating-linear-gradient(90deg, var(--surface-hover) 0 10px, transparent 10px 13px)'
                      : 'repeating-linear-gradient(90deg, var(--surface-hover) 0 10px, transparent 10px 13px)',
                    boxShadow: !isClip ? 'none' : selectedBlock ? 'inset 0 0 0 1.5px var(--primary)' : 'inset 0 0 0 1px var(--border)',
                  }}
                >
                  {(showSpeed || showZoom) && blockPx >= 34 && (
                    <span
                      className="absolute flex items-center gap-1 font-mono select-none"
                      style={{ top: 3, right: 5, fontSize: 9.5, fontWeight: 700, padding: '1px 5px', borderRadius: 5, background: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}
                    >
                      {showZoom && (
                        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
                      )}
                      {showSpeed && <span>{segSpeed}×</span>}
                    </span>
                  )}
                </div>
              )
            })}
            {/* cut junctions: a slim slit where footage was removed, so a join
                reads differently from a plain split boundary */}
            {isClip && segs.slice(0, -1).map((seg, i) =>
              segs[i + 1].start - seg.end > 0.05 ? (
                <span
                  key={`cut-${seg.id}`}
                  className="absolute pointer-events-none"
                  style={{ top: -2, bottom: -2, left: `${(disp(seg.end) / dispLen) * 100}%`, width: 3, marginLeft: -1.5, background: 'var(--panel)', zIndex: 5 }}
                />
              ) : null,
            )}
            {/* selection */}
            {isClip && selection && (
              <div
                className="absolute pointer-events-none"
                style={{
                  top: 0,
                  bottom: 0,
                  left: `${(disp(selection.a) / dispLen) * 100}%`,
                  width: `${(Math.max(disp(selection.b) - disp(selection.a), 0.01) / dispLen) * 100}%`,
                  background: 'var(--primary-soft)',
                  borderLeft: '1.5px solid var(--primary)',
                  borderRight: '1.5px solid var(--primary)',
                }}
              />
            )}
            {/* split-mode hover indicator */}
            {isClip && splitMode && hoverT != null && (
              <div
                className="absolute pointer-events-none"
                style={{
                  top: -3,
                  bottom: -3,
                  left: `${(disp(hoverT) / dispLen) * 100}%`,
                  width: 2,
                  marginLeft: -1,
                  background: hoverSplittable ? 'var(--primary)' : 'var(--text-dim)',
                  opacity: hoverSplittable ? 1 : 0.45,
                  zIndex: 12,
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
                  style={{ left: `${(inT / dispLen) * 100}%`, top: '50%', transform: 'translate(-50%, -50%)', width: 7, height: 26, borderRadius: 4, background: 'var(--primary)', cursor: 'ew-resize', touchAction: 'none' }}
                />
                <span
                  onPointerDown={(e) => startTrimDrag(e, 'out')}
                  title={t('studio.vmTrimHandleHint')}
                  className="absolute z-10"
                  style={{ left: `${((inT + len) / dispLen) * 100}%`, top: '50%', transform: 'translate(-50%, -50%)', width: 7, height: 26, borderRadius: 4, background: 'var(--primary)', cursor: 'ew-resize', touchAction: 'none' }}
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
                    left: `${Math.min(99, ((inT + at) / dispLen) * 100)}%`,
                    width: `${Math.max(0.8, (durEl / dispLen) * 100)}%`,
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
            <div className="absolute pointer-events-none" style={{ left: `${(playD / dispLen) * 100}%`, top: 13, height: 48, width: 2, marginLeft: -1, background: 'var(--primary)', zIndex: 15 }}>
              <span className="absolute" style={{ top: -1, left: '50%', transform: 'translateX(-50%)', width: 9, height: 9, borderRadius: 3, background: 'var(--primary)' }} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function TlBtn({ onClick, title, disabled, wide, active, children }: { onClick: () => void; title: string; disabled?: boolean; wide?: boolean; active?: boolean; children: ReactNode }) {
  const rest = {
    background: active ? 'var(--primary-softer)' : 'var(--panel)',
    color: active ? 'var(--primary-ink)' : 'var(--text-muted)',
    border: `1px solid ${active ? 'var(--primary)' : 'var(--border)'}`,
  }
  return (
    <button
      onClick={onClick}
      title={title}
      aria-label={title}
      disabled={disabled}
      className="grid place-items-center shrink-0 disabled:opacity-45"
      style={{ minWidth: 34, height: 34, padding: wide ? '0 9px' : 0, borderRadius: 9, ...rest }}
      onMouseEnter={(e) => { if (!disabled && !active) { e.currentTarget.style.background = 'var(--surface-hover)'; e.currentTarget.style.color = 'var(--text)' } }}
      onMouseLeave={(e) => { e.currentTarget.style.background = rest.background; e.currentTarget.style.color = rest.color }}
    >
      {children}
    </button>
  )
}
