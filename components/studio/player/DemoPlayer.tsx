'use client'

import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { ClipSegment, CtaConfig, DemoStep, DemoStyle, StepElement, IntroCard, ExitCard, SectionMeta, TourConfig } from '@/lib/studio/types'
import { elementKind, isRegionElement, resolveCtaAction, zoomScaleFromRegion, elementVisibleAt } from '@/lib/studio/types'
import { clipLen, segmentSpeed, segmentsOf, sourceToPlayed, wallRemainingAt } from '@/lib/studio/clip-ops'
import { groupSteps } from '@/lib/studio/sections'
import { dotAnchor, manualDotPlacement, resolvePlacement } from '@/lib/studio/placement'
import BrowserFrame, { BROWSER_BAR_H } from './BrowserFrame'
import { Beacon, ElementCardView, ModalView, IntroOverlay, ExitOverlay } from './ElementOverlay'

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)

/** Sanitize a CTA URL: trim, default to https://, allow only http(s). */
function normalizeCtaUrl(raw: string | undefined): string | null {
  const s = raw?.trim()
  if (!s) return null
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`
  try {
    const u = new URL(candidate)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null
  } catch {
    return null
  }
}

/**
 * Zoom transform for a step. While the playhead is inside a segment that has
 * its own zoom region, that region wins. Otherwise, when the author has defined
 * a step-level `region`, the player zooms into that exact rectangle (scale =
 * 1/region.w, centered on the region); else it falls back to the legacy gentle
 * auto-zoom centered on the step's primary element. Either way the image still
 * fully covers the frame (no empty borders) thanks to the [1-scale, 0]
 * translation clamp.
 */
export function computeZoom(step: DemoStep, seg: ClipSegment | null): { scale: number; tx: number; ty: number } {
  const region = seg?.zoom ?? (step.zoom?.enabled ? step.zoom.region : undefined)
  let scale: number
  let cx: number
  let cy: number
  if (region) {
    scale = zoomScaleFromRegion(region)
    cx = region.x + region.w / 2
    cy = region.y + region.h / 2
  } else {
    if (!step.zoom?.enabled) return { scale: 1, tx: 0, ty: 0 }
    const el = step.hotspots[0]
    if (!el) return { scale: 1, tx: 0, ty: 0 }
    scale = step.zoom.scale ?? 1.12
    cx = el.x + el.w / 2
    cy = el.y + el.h / 2
  }
  // tx/ty are fractions of the layer; clamp into [1-scale, 0] so edges stay covered.
  const txf = clamp(0.5 - cx * scale, 1 - scale, 0)
  const tyf = clamp(0.5 - cy * scale, 1 - scale, 0)
  return { scale, tx: txf * 100, ty: tyf * 100 }
}

// Step-through viewer shared by the editor preview and the public share page (/d).
export default function DemoPlayer({
  steps,
  title,
  intro,
  outro,
  sections,
  tour,
  freeRoam,
  autoplay = true,
  initialIndex = 0,
  demoStyle,
  onStepChange,
  onComplete,
}: {
  steps: DemoStep[]
  title?: string
  intro?: IntroCard | null
  outro?: ExitCard | null
  sections?: SectionMeta[]
  tour?: TourConfig | null
  /** Clone Mode: clicking a hotspot with a `target` jumps to that step instead
   *  of advancing linearly, and a screen switcher is shown for free navigation. */
  freeRoam?: boolean
  /** Per-demo behaviour (default true): clips/stills auto-advance when they
   *  finish. When false, clips still play but pause at their end and the viewer
   *  advances manually (Next / arrows / beacons). */
  autoplay?: boolean
  /** Open on this step (e.g. the editor preview starts on the step being edited). */
  initialIndex?: number
  /** Demo-wide default look: elements without their own color/beacon style
   *  inherit it, and it tints the player chrome (dots, Next, CTAs, tour). */
  demoStyle?: DemoStyle | null
  /** Fired with the current step index whenever it changes (for share tracking). */
  onStepChange?: (index: number) => void
  /** Fired once the viewer reaches the end of the demo (for share tracking). */
  onComplete?: () => void
}) {
  const { t } = useTranslation()
  const [index, setIndex] = useState(() => Math.min(Math.max(0, initialIndex), Math.max(0, steps.length - 1)))
  // Which region element (zoomed layer) the pointer is over — expands that
  // element's hide-on-mouse-out card in the overlay layer.
  const [hoveredElId, setHoveredElId] = useState<string | null>(null)
  // Bumped to replay the CURRENT step (progress-dot click on the active index) —
  // setIndex(same) alone would never re-trigger the clip start effect.
  const [replayNonce, setReplayNonce] = useState(0)
  const [started, setStarted] = useState(false)
  const [ended, setEnded] = useState(false)
  const [tourOpen, setTourOpen] = useState(false)
  // Measured stage height (content box). Sizing from the real container makes
  // the player fill whatever hosts it — the full /d page, the editor preview,
  // or an embed iframe of any size — where viewport math cannot.
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null)
  const [stageH, setStageH] = useState<number | null>(null)
  const total = steps.length
  const step = steps[index]
  const exitEnabled = !!outro?.enabled
  // Player chrome accent (dots, Next, tour badges, intro/exit CTAs) follows the
  // demo style, falling back to brand orange.
  const chrome = demoStyle?.color || '#FA7A05'

  // Report progress to optional observers (the share-page tracker).
  useEffect(() => { onStepChange?.(index) }, [index, onStepChange])
  useEffect(() => { if (ended) onComplete?.() }, [ended, onComplete])
  // Reaching the last step counts as completion even when no exit card is shown.
  useEffect(() => { if (total > 0 && index === total - 1) onComplete?.() }, [index, total, onComplete])

  // Tour chapters = sections that contain steps (reuses the editor grouping helper).
  const tourChapters = useMemo(
    () => groupSteps(steps, sections ?? []).filter((g) => g.items.length > 0),
    [steps, sections],
  )
  const tourAvailable = !!tour?.enabled && (sections?.length ?? 0) > 0 && tourChapters.length > 0
  const activeChapter = tourChapters.findIndex((g) => g.items.some((it) => it.index === index))
  const jumpToChapter = useCallback((firstIndex: number) => {
    setEnded(false)
    setStarted(true)
    setIndex(firstIndex)
    setTourOpen(false)
  }, [])

  // Advance forward: step through, then reveal the exit card on the last step.
  const advance = useCallback(() => {
    if (!!intro?.enabled && !started && index === 0) {
      setStarted(true)
      return
    }
    if (index < total - 1) setIndex(index + 1)
    else if (exitEnabled) setEnded(true)
  }, [index, total, exitEnabled, intro?.enabled, started])

  const back = useCallback(() => {
    if (ended) setEnded(false)
    else setIndex((i) => Math.max(i - 1, 0))
  }, [ended])

  // Free-roam (Clone Mode): jump straight to a target step id when a hotspot is
  // clicked, so the viewer clicks through screens like the real app.
  const navigateTo = useCallback((targetId: string) => {
    const i = steps.findIndex((s) => s.id === targetId)
    if (i >= 0) { setEnded(false); setStarted(true); setIndex(i) }
  }, [steps])

  // Welcome card gate: while visible, it owns the stage — the only way forward
  // is its action button (setStarted).
  const introVisible = !!intro?.enabled && !started && index === 0

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') advance()
      if (e.key === 'ArrowLeft') back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [advance, back, introVisible])

  // Active segment during clip playback — drives per-segment zoom; the existing
  // 600ms transform transition animates the zoom whenever the segment changes.
  const [activeSegId, setActiveSegId] = useState<string | null>(null)
  const activeSegRef = useRef<string | null>(null)
  const zoom = useMemo(() => {
    if (!step) return { scale: 1, tx: 0, ty: 0 }
    const seg = activeSegId ? segmentsOf(step).find((s) => s.id === activeSegId) ?? null : null
    return computeZoom(step, seg)
  }, [step, activeSegId])

  useEffect(() => {
    if (!stageEl) return
    const ro = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect.height
      if (h) setStageH(h)
    })
    ro.observe(stageEl)
    return () => ro.disconnect()
  }, [stageEl])

  // Video Mix: a clip step plays its trimmed source range as video.
  const isClip = !!(step && step.media_kind === 'clip' && step.clip?.src)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [clipT, setClipT] = useState(0)
  const advanced = useRef(false)
  // Pending post-roll advance (a clip's custom delay after its end).
  const postRoll = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Autoplay-blocked fallback advance; a ref so the modal gate / CTA resume
  // can clear and re-arm it with the remaining wall time.
  const fallback = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Hovered progress-bar segment (progress Player view): index + center-x for
  // the floating step-thumbnail preview.
  const [navHover, setNavHover] = useState<{ i: number; cx: number } | null>(null)
  // Elements dismissed by a 'continue' CTA on the current step (a dismissed
  // modal unblocks playback; a dismissed card hides for the rest of the step).
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => { setDismissed(new Set()) }, [index, replayNonce])

  // A centered modal element (media / text) takes over the step until its CTA
  // dismisses it. Timing-aware (a timed modal only gates inside its window)
  // and dismissal-aware — the player used to show modals unfiltered.
  const visibleModalAt = useCallback(
    (playedT: number, skip: ReadonlySet<string> = dismissed) =>
      step?.hotspots.find((el) => {
        const k = elementKind(el)
        return (k === 'mediaModal' || k === 'textModal') && !skip.has(el.id) && elementVisibleAt(el, playedT, isClip)
      }) ?? null,
    [step, isClip, dismissed],
  )
  const modalEl = visibleModalAt(clipT)
  const blocking = !!modalEl

  // Anything that freezes clip playback while visible: modals always; region
  // elements (hotspot / tooltip / arrow) only when their "Pause video" toggle
  // is on. Region gates don't take over rendering — they pause the footage so
  // the viewer can read, then a click (region = continue, card button = its
  // CTA) dismisses them.
  const isGating = useCallback((el: StepElement) => {
    const k = elementKind(el)
    return k === 'mediaModal' || k === 'textModal' || (isRegionElement(el) && el.pauseClip === true)
  }, [])
  const visibleGateAt = useCallback(
    (playedT: number, skip: ReadonlySet<string> = dismissed) =>
      step?.hotspots.find((el) => isGating(el) && !skip.has(el.id) && elementVisibleAt(el, playedT, isClip)) ?? null,
    [step, isClip, dismissed, isGating],
  )

  // Fallback auto-advance for a clip (guards against blocked media events):
  // armed with the REMAINING wall time from a played-domain playhead, so it can
  // be re-armed after a modal pause. Autoplay-off clips never auto-advance.
  const armFallback = useCallback((playedT: number) => {
    if (fallback.current) { clearTimeout(fallback.current); fallback.current = null }
    if (!step?.clip || step.clip.out == null) return
    if (!(step.clip.autoplay ?? autoplay)) return
    const ms = (wallRemainingAt(step, playedT) + (step.clip.hold ?? 0)) * 1000 + 500
    fallback.current = setTimeout(() => {
      if (!advanced.current) { advanced.current = true; advance() }
    }, ms)
  }, [step, autoplay, advance])

  // Seek a clip step to its first segment and auto-play it (when not gated by
  // the intro or a modal element). The fallback timer guarantees auto-advance
  // even if the browser blocks autoplay (so the playthrough never stalls on a
  // clip that wouldn't start).
  useEffect(() => {
    advanced.current = false
    setClipT(0)
    activeSegRef.current = null
    setActiveSegId(null)
    if (postRoll.current) { clearTimeout(postRoll.current); postRoll.current = null }
    if (fallback.current) { clearTimeout(fallback.current); fallback.current = null }
    const v = videoRef.current
    if (!v || !isClip || !step?.clip) return
    if (introVisible || ended) {
      // The intro/exit card owns the stage: actively stop any clip that was
      // already running (e.g. navigating back to the first step, or opening
      // the exit card mid-clip) — an early return alone would let it keep
      // playing behind the overlay.
      v.pause()
      return
    }
    const first = segmentsOf(step)[0]
    activeSegRef.current = first.id
    setActiveSegId(first.id)
    v.playbackRate = segmentSpeed(step, first)
    v.muted = step.clip.muted ?? false
    // A gating element visible at played-time 0 (modal, or a region element
    // with Pause video on) owns the step from the start: show the first frame
    // but neither play nor arm auto-advance — its click is the way forward.
    // (Explicit empty skip-set: `dismissed` still holds the previous step's
    // ids until its reset effect runs.)
    const gatedAtStart = !!visibleGateAt(0, new Set())
    const start = () => {
      try { v.currentTime = first.start } catch { /* not ready yet */ }
      if (!gatedAtStart) v.play().catch(() => { /* autoplay may be blocked — fallback timer covers it */ })
    }
    if (v.readyState >= 1) start()
    else v.addEventListener('loadedmetadata', start, { once: true })
    if (!gatedAtStart) armFallback(0)
    return () => {
      if (fallback.current) { clearTimeout(fallback.current); fallback.current = null }
      if (postRoll.current) { clearTimeout(postRoll.current); postRoll.current = null }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, replayNonce, isClip, introVisible, ended, autoplay])

  // Segment walk: surface the PLAYED playhead, seek over deleted gaps, switch
  // playbackRate/zoom at segment boundaries, auto-advance at the end.
  const onClipTime = useCallback(() => {
    const v = videoRef.current
    if (!v || !step?.clip) return
    const segs = segmentsOf(step)
    const t = v.currentTime
    const playedT = clamp(sourceToPlayed(step, t), 0, clipLen(step))
    setClipT(playedT)
    // A visible gate (modal, or a Pause-video region element) owns the step:
    // freeze playback and every auto-advance path until a click dismisses it.
    // Returning before the end branch means a gate whose window covers the
    // clip end makes its click the only exit.
    if (visibleGateAt(playedT)) {
      if (!v.paused) v.pause()
      if (fallback.current) { clearTimeout(fallback.current); fallback.current = null }
      if (postRoll.current) { clearTimeout(postRoll.current); postRoll.current = null }
      return
    }
    if (t >= segs[segs.length - 1].end - 0.05) {
      if (!advanced.current) {
        advanced.current = true
        v.pause()
        if (step.clip.autoplay ?? autoplay) {
          // Custom delay = post-roll pause after the clip's end.
          const post = (step.clip.hold ?? 0) * 1000
          if (post > 0) postRoll.current = setTimeout(() => { postRoll.current = null; advance() }, post)
          else advance()
        }
      }
      return
    }
    const seg = segs.find((s) => t >= s.start - 1e-6 && t < s.end) ?? null
    if (!seg) {
      // Deleted range → jump to the next part.
      const next = segs.find((s) => t < s.start)
      if (next) { try { v.currentTime = next.start } catch { /* not ready */ } }
      return
    }
    if (activeSegRef.current !== seg.id) {
      activeSegRef.current = seg.id
      setActiveSegId(seg.id)
      v.playbackRate = segmentSpeed(step, seg)
    }
  }, [step, advance, autoplay, visibleGateAt])

  // The single CTA executor behind modal buttons and card "Next" buttons.
  // 'continue' (the clip default) dismisses the element and resumes the video
  // exactly where the modal paused it — never skipping the remaining footage.
  const performCta = useCallback((el: StepElement, cta?: CtaConfig) => {
    const action = resolveCtaAction(cta, isClip)
    if (action === 'url') {
      const url = normalizeCtaUrl(cta?.url)
      if (url) window.open(url, '_blank', 'noopener,noreferrer')
      return // the element stays visible — the viewer isn't stranded
    }
    if (action === 'chapter') {
      const g = tourChapters.find((x) => x.section?.id === cta?.sectionId)
      if (g && g.items.length > 0) jumpToChapter(g.items[0].index)
      else advance() // deleted/empty section degrades to next
      return
    }
    if (action === 'next') { advance(); return }
    // 'continue'
    const next = new Set(dismissed)
    next.add(el.id)
    setDismissed(next)
    if (!isClip) return // still step: blocking clears, the hold timer resumes
    const v = videoRef.current
    if (!v || !step?.clip) return
    if (visibleGateAt(clipT, next)) return // another gate still holds playback
    if (advanced.current || clipT >= clipLen(step) - 0.1) {
      // The clip already finished behind the modal — continuing means moving on
      // (this is also the manual advance for autoplay-off clips).
      advanced.current = true
      advance()
      return
    }
    v.play().catch(() => {}) // user gesture — autoplay policies allow it
    armFallback(clipT)
  }, [isClip, dismissed, step, clipT, advance, jumpToChapter, tourChapters, visibleGateAt, armFallback])

  // Still steps hold for clip.hold seconds, then auto-advance (continuous
  // playback). Per-step override wins over the demo-level autoplay setting.
  useEffect(() => {
    if (!(step?.clip?.autoplay ?? autoplay) || isClip || introVisible || ended || blocking) return
    const holdMs = Math.max(0.5, step?.clip?.hold ?? 3) * 1000
    const id = setTimeout(() => advance(), holdMs)
    return () => clearTimeout(id)
  }, [index, isClip, introVisible, ended, blocking, step, advance, autoplay])

  if (total === 0 || !step) {
    return (
      <div className="flex items-center justify-center h-full" style={{ color: 'var(--text-muted)' }}>
        This demo has no steps yet.
      </div>
    )
  }

  const aspect = step.image_width && step.image_height ? `${step.image_width}/${step.image_height}` : undefined
  const imgAspect = step.image_width && step.image_height ? step.image_width / step.image_height : 16 / 9
  const framed = demoStyle?.frame === 'browser'

  // On a clip, an element with timing only shows while the playhead is inside
  // it; a 'continue' CTA dismisses its element for the rest of the step.
  const elementVisible = (el: StepElement) => elementVisibleAt(el, clipT, isClip) && !dismissed.has(el.id)

  return (
    <div className="flex flex-col h-full" style={{ background: demoStyle?.shareBg || 'var(--bg)' }}>
      {/* Stage — optionally wrapped in the browser-window chrome. */}
      <div ref={setStageEl} className="flex-1 flex items-center justify-center p-4 overflow-hidden">
        {(() => {
          const stage = (
        <div className="relative inline-block">
          {/* Invisible sizer: gives the stage the image's box without being affected by zoom.
              Height-capped by the MEASURED stage (exact in any host, incl. embed iframes);
              the viewport calc only bridges the first pre-measure paint. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={step.image_url}
            alt=""
            aria-hidden
            className="block max-w-full"
            style={{
              visibility: 'hidden',
              aspectRatio: aspect,
              maxHeight: stageH != null ? stageH - (framed ? BROWSER_BAR_H : 0) : 'calc(100vh - 220px)',
            }}
          />

          {/* Clip layer: only the zoomed image + beacons are clipped to the
              frame. When the browser frame is on, it owns the radius/shadow. */}
          <div
            className={`absolute inset-0 overflow-hidden ${framed ? '' : 'rounded-lg'}`}
            style={{ boxShadow: framed ? 'none' : '0 8px 32px rgba(0,0,0,0.25)' }}
          >
            <div
              className="absolute inset-0"
              style={{
                transformOrigin: '0 0',
                transform: `translate(${zoom.tx}%, ${zoom.ty}%) scale(${zoom.scale})`,
                transition: 'transform 600ms cubic-bezier(.4,0,.2,1)',
                willChange: 'transform',
              }}
            >
              {isClip ? (
                // eslint-disable-next-line jsx-a11y/media-has-caption
                <video
                  ref={videoRef}
                  src={step.clip!.src}
                  poster={step.image_url || undefined}
                  playsInline
                  onTimeUpdate={onClipTime}
                  className="block w-full h-full object-cover"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={step.image_url} alt={step.title || `Step ${index + 1}`} className="block w-full h-full" />
              )}
              {step.hotspots.filter(elementVisible).map((el) => (
                <Beacon
                  key={el.id}
                  element={el}
                  onAdvance={advance}
                  onNavigate={freeRoam ? navigateTo : undefined}
                  // Pause-video gates always leave a way out: clicking the
                  // region continues the clip (dismiss + resume in place).
                  onResume={isClip && el.pauseClip ? () => performCta(el, undefined) : undefined}
                  demoStyle={demoStyle}
                  stageAspect={imgAspect}
                  onHoverChange={(h) => setHoveredElId((prev) => (h ? el.id : prev === el.id ? null : prev))}
                />
              ))}
            </div>
          </div>

          {/* Overlay layer: NOT zoomed and NOT clipped — crisp callout cards
              (and, for hotspots, the big dot the card hangs off). */}
          <div className="absolute inset-0 pointer-events-none">
            {!introVisible && !ended &&
              step.hotspots.filter(elementVisible).map((el) => {
                const manual = el.card?.x != null && el.card?.y != null
                const project = (px: number, py: number) => ({
                  x: clamp(px * zoom.scale + zoom.tx / 100, 0, 1),
                  y: clamp(py * zoom.scale + zoom.ty / 100, 0, 1),
                })
                if (isRegionElement(el)) {
                  // Manual cards re-anchor the dot/tail to the region edge facing
                  // the dragged card; placement/auto cards resolve as stored (auto
                  // judged from the projected centre — what the viewer sees). The
                  // anchor itself is computed in image space then projected.
                  const centre = project(el.x + el.w / 2, el.y + el.h / 2)
                  const { side, align } = manual
                    ? manualDotPlacement(el, el.card!.x!, el.card!.y!)
                    : resolvePlacement(el.card?.placement, centre.x, centre.y)
                  const anchorPt = dotAnchor(el, side, align)
                  const dotAt = project(anchorPt.x, anchorPt.y)
                  const at = manual ? project(el.card!.x!, el.card!.y!) : dotAt
                  // Click precedence: free-roam target › click-to-advance
                  // (original meaning: jump to the next step) › Pause-video
                  // resume (dismiss the gate and continue the clip in place).
                  const onClick = el.target && freeRoam
                    ? () => navigateTo(el.target!)
                    : el.clickAdvance
                      ? advance
                      : isClip && el.pauseClip
                        ? () => performCta(el, undefined)
                        : undefined
                  return (
                    <ElementCardView
                      key={el.id}
                      element={el}
                      ax={at.x}
                      ay={at.y}
                      manual={manual}
                      onAdvance={advance}
                      demoStyle={demoStyle}
                      anchor={{
                        ax: dotAt.x,
                        ay: dotAt.y,
                        side,
                        align,
                        showDot: elementKind(el) === 'hotspot',
                        accent: el.color || demoStyle?.color || '#FA7A05',
                        beaconStyle: el.beaconStyle ?? demoStyle?.beaconStyle ?? 'pulse',
                        onClick,
                        // Unclamped — clamping would distort the rect under zoom;
                        // the tail target point is clamped where it's used.
                        region: {
                          x: el.x * zoom.scale + zoom.tx / 100,
                          y: el.y * zoom.scale + zoom.ty / 100,
                          w: el.w * zoom.scale,
                          h: el.h * zoom.scale,
                        },
                      }}
                      regionHovered={hoveredElId === el.id}
                      stepIndex={index}
                      stepTotal={total}
                      onBack={index > 0 ? back : undefined}
                      onCta={() => performCta(el, el.card?.cta)}
                    />
                  )
                }
                const at = manual ? project(el.card!.x!, el.card!.y!) : project(el.x + el.w / 2, el.y + el.h / 2)
                return <ElementCardView key={el.id} element={el} ax={at.x} ay={at.y} manual={manual} onAdvance={advance} demoStyle={demoStyle} onCta={() => performCta(el, el.card?.cta)} />
              })}
          </div>

          {/* Media / text modal — centered over the step */}
          {modalEl && !introVisible && !ended && (
            <ModalView element={modalEl} onAction={() => performCta(modalEl, modalEl.modal?.cta)} demoStyle={demoStyle} />
          )}

          {/* Welcome card */}
          {introVisible && intro && <IntroOverlay intro={intro} onStart={() => setStarted(true)} fallbackEyebrow={title} accent={chrome} />}

          {/* Exit card */}
          {ended && outro && (
            <ExitOverlay outro={outro} onReplay={() => { setEnded(false); setIndex(0) }} fallbackEyebrow={title} accent={chrome} />
          )}

          {/* Guided tour — Chapters button */}
          {tourAvailable && !introVisible && !tourOpen && (
            <button
              onClick={() => setTourOpen(true)}
              className="absolute bottom-3 left-3 z-20 flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-white"
              style={{ background: '#14213D', boxShadow: '0 6px 18px rgba(0,0,0,0.3)' }}
            >
              <span>☰ {t('studio.chapters')}</span>
              {activeChapter >= 0 && (
                <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px]" style={{ background: chrome }}>
                  {activeChapter + 1}
                </span>
              )}
            </button>
          )}

          {/* Guided tour — chapter panel */}
          {tourOpen && (
            <div
              className="absolute inset-0 z-40 flex items-center justify-center pointer-events-auto p-4"
              style={{ background: 'rgba(6,10,18,0.6)', backdropFilter: 'blur(2px)' }}
              onClick={() => setTourOpen(false)}
            >
              <div
                className="rounded-2xl w-[min(100%,26rem)] max-h-[85%] overflow-auto p-5"
                style={{ background: '#14213D', color: '#fff', boxShadow: '0 20px 60px rgba(0,0,0,0.45)' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between">
                  <div className="text-lg font-bold">{title || t('studio.chapters')}</div>
                  <button onClick={() => setTourOpen(false)} className="text-white/60 text-sm leading-none">✕</button>
                </div>
                <div className="text-xs mb-3" style={{ color: 'rgba(255,255,255,0.7)' }}>{t('studio.tourSubtitle')}</div>
                <div className="flex flex-col">
                  {tourChapters.map((g, i) => (
                    <button
                      key={g.section?.id ?? 'ungrouped'}
                      onClick={() => jumpToChapter(g.items[0].index)}
                      className="flex items-center gap-3 py-2.5 text-left"
                      style={{ borderTop: i > 0 ? '1px solid rgba(255,255,255,0.08)' : 'none' }}
                    >
                      <span
                        className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                        style={{ background: i === activeChapter ? chrome : 'rgba(255,255,255,0.12)' }}
                      >
                        {i + 1}
                      </span>
                      <span className="flex-1 text-sm font-medium">{g.section?.name ?? t('studio.ungrouped')}</span>
                      <span className="text-xs" style={{ color: 'rgba(255,255,255,0.6)' }}>
                        {t('studio.stepCount', { count: g.items.length })}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
          )
          return framed ? <BrowserFrame>{stage}</BrowserFrame> : stage
        })()}
      </div>

      {/* Caption */}
      {(step.title || step.caption) && (
        <div className="px-6 pb-2 text-center">
          {step.title && <div className="font-semibold text-base" style={{ color: 'var(--text)' }}>{step.title}</div>}
          {step.caption && <div className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>{step.caption}</div>}
        </div>
      )}

      {/* Controls — classic buttons+dots, or the slim segmented progress bar
          ("Player view" in Demo settings). Same navigation semantics either
          way; the bar adds live clip fill and hover step previews. */}
      {demoStyle?.playerNav === 'progress' ? (
        <div className="flex items-center gap-3 py-3 px-6" style={{ borderTop: '1px solid var(--border)' }}>
          <div className="relative flex items-center gap-1.5 flex-1">
            {steps.map((s, i) => {
              // Finished steps are full; the current clip fills as it plays.
              const stepClip = s.media_kind === 'clip' && !!s.clip?.src
              const fill = ended || i < index
                ? 100
                : i > index
                  ? 0
                  : stepClip
                    ? Math.min(100, (clipLen(s) > 0 ? (clipT / clipLen(s)) * 100 : 100))
                    : 100
              return (
                <button
                  key={s.id}
                  disabled={introVisible}
                  onClick={() => { setEnded(false); if (i === index) setReplayNonce((n) => n + 1); else setIndex(i) }}
                  onMouseEnter={(e) => {
                    const el = e.currentTarget
                    setNavHover({ i, cx: el.offsetLeft + el.offsetWidth / 2 })
                  }}
                  onMouseLeave={() => setNavHover(null)}
                  aria-label={`Go to step ${i + 1}`}
                  className="flex-1 py-2 group"
                >
                  <span className="block h-1.5 rounded-full overflow-hidden transition-colors" style={{ background: 'var(--border)' }}>
                    <span
                      className="block h-full rounded-full"
                      style={{ width: `${fill}%`, background: chrome, transition: 'width 250ms linear' }}
                    />
                  </span>
                </button>
              )
            })}
            {navHover && steps[navHover.i]?.image_url && (
              <div
                className="absolute bottom-full mb-2 w-40 rounded-lg overflow-hidden pointer-events-none"
                style={{
                  left: navHover.cx,
                  transform: 'translateX(-50%)',
                  background: 'var(--panel)',
                  border: '1px solid var(--border)',
                  boxShadow: 'var(--sh-md)',
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={steps[navHover.i].image_url} alt="" className="block w-full aspect-video object-cover" />
                <span
                  className="absolute top-1.5 left-1.5 w-5 h-5 rounded-md grid place-items-center text-[10px] font-bold text-white"
                  style={{ background: chrome }}
                >
                  {navHover.i + 1}
                </span>
              </div>
            )}
          </div>
          <span className="text-xs tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
            {index + 1} / {total}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={back}
              disabled={introVisible || (index === 0 && !ended)}
              aria-label="Previous step"
              className="w-7 h-7 rounded-md grid place-items-center text-sm font-semibold disabled:opacity-40"
              style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
            >
              ‹
            </button>
            <button
              onClick={advance}
              disabled={ended || (index === total - 1 && !exitEnabled && !introVisible)}
              aria-label="Next step"
              className="w-7 h-7 rounded-md grid place-items-center text-sm font-semibold text-white disabled:opacity-40"
              style={{ background: chrome }}
            >
              ›
            </button>
          </div>
        </div>
      ) : (
      <div className="flex items-center justify-center gap-4 py-3 px-6" style={{ borderTop: '1px solid var(--border)' }}>
        <button
          onClick={back}
          disabled={introVisible || (index === 0 && !ended)}
          className="px-4 py-1.5 rounded-md text-sm font-medium disabled:opacity-40"
          style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
        >
          ‹ Prev
        </button>

        <div className="flex items-center gap-1.5">
          {steps.map((s, i) => (
            <button
              key={s.id}
              disabled={introVisible}
              onClick={() => { setEnded(false); if (i === index) setReplayNonce((n) => n + 1); else setIndex(i) }}
              aria-label={`Go to step ${i + 1}`}
              className="w-2 h-2 rounded-full transition-all"
              style={{ background: i === index && !ended ? chrome : 'var(--border)', transform: i === index && !ended ? 'scale(1.4)' : 'none' }}
            />
          ))}
        </div>

        <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
          {index + 1} / {total}
        </span>

        <button
          onClick={advance}
          disabled={ended || (index === total - 1 && !exitEnabled && !introVisible)}
          className="px-4 py-1.5 rounded-md text-sm font-semibold text-white disabled:opacity-40"
          style={{ background: chrome }}
        >
          Next ›
        </button>
      </div>
      )}

      {title && <span className="sr-only">{title}</span>}
    </div>
  )
}
