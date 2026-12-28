'use client'

import { Fragment, useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import { deleteDemo, getDemo, listDemos, replaceSteps, updateDemo, errorMessage } from '@/lib/studio/demo-service'
import { framesToSteps, uploadElementMedia, uploadScreenshot } from '@/lib/studio/storage'
import { autoSampleFrames, extractFrameAt } from '@/lib/studio/frame-extraction'
import {
  SPEEDS,
  clearSegments,
  clipLen,
  fmt,
  parse,
  playedToSource,
  segmentAtPlayed,
  segmentAtSource,
  segmentSpeed,
  segmentsOf,
  setSegmentZoom,
  sourceToPlayed,
  trimClipIn,
  trimClipOut,
  wallLen,
} from '@/lib/studio/clip-ops'
import { useDocHistory } from '@/lib/studio/use-doc-history'
import type { Demo, DemoStep, DemoAsset, DemoListItem, MediaKind, StepElement, IntroCard, ExitCard, SectionMeta, ZoomRegion } from '@/lib/studio/types'
import { defaultZoomRegion, elementKind, elementVisibleAt, isRegionElement } from '@/lib/studio/types'
import { resolvePlacement, rotatePlacement } from '@/lib/studio/placement'
import { createAsset } from '@/lib/studio/asset-service'
import { groupSteps, reflowSteps } from '@/lib/studio/sections'
import VideoMixTimeline from '@/components/studio/editor/VideoMixTimeline'
import DemoPlayer, { computeZoom } from '@/components/studio/player/DemoPlayer'
import DemoPublishBar from '@/components/studio/editor/DemoPublishBar'
import StepCanvas from '@/components/studio/editor/StepCanvas'
import EditorToolbar, { type EditorTool } from '@/components/studio/editor/EditorToolbar'
import EditorTopBar from '@/components/studio/editor/EditorTopBar'
import DemoSettingsDialog from '@/components/studio/editor/DemoSettingsDialog'
import ShareDialog from '@/components/share/ShareDialog'
import EditorCaptureOverlay from '@/components/studio/capture/EditorCaptureOverlay'
import PropertiesPanel from '@/components/studio/editor/PropertiesPanel'
import { PagePreview, PageSettings } from '@/components/studio/editor/PageEditor'
import AddStepMenu from '@/components/studio/editor/AddStepMenu'
import InsertStepZone from '@/components/studio/editor/InsertStepZone'
import PageCard from '@/components/studio/editor/PageCard'
import SectionHeaderRow from '@/components/studio/editor/SectionHeaderRow'
import { RailStepControls } from '@/components/studio/editor/RailCtrlBtn'
import StepAutoplayDialog, { applyAutoplayPatch, autoplaySummary, type StepAutoplayPatch } from '@/components/studio/editor/StepAutoplayDialog'
import SourcesList from '@/components/studio/editor/SourcesList'
import ViewportZoomControl, { useViewportZoom } from '@/components/studio/editor/ViewportZoomControl'
import LibrarySourcePicker from '@/components/studio/editor/LibrarySourcePicker'
import LibraryMediaPicker from '@/components/studio/editor/LibraryMediaPicker'
import SourceCapturePanel from '@/components/studio/editor/SourceCapturePanel'
import type { LibraryAsset } from '@/lib/studio/types'

/**
 * Video Mix editor. Reuses the demo/step storage but presents a clip/still
 * timeline surface. Core state (step type, trim, speed, callouts) is wired and
 * saved; the timeline scrubbing and on-canvas callout dragging are visual stubs.
 */
export default function VideoMixEditor() {
  const { t } = useTranslation()
  const router = useRouter()
  const params = useSearchParams()
  const { canCreate, loading: orgLoading } = useOrg()
  const { user } = useStudioAuth()
  const id = params.get('id')

  useEffect(() => {
    if (!orgLoading && !canCreate) router.replace('/studio/content')
  }, [orgLoading, canCreate, router])

  const [demo, setDemo] = useState<Demo | null>(null)
  const [steps, setSteps] = useState<DemoStep[]>([])
  // Source recordings live on the demo; the editor cuts steps from them.
  const [assets, setAssets] = useState<DemoAsset[]>([])
  const [activeAssetId, setActiveAssetId] = useState<string | null>(null)
  // Which surface the canvas shows: a selected step, or a source for detection.
  const [canvasView, setCanvasView] = useState<'step' | 'source'>('source')
  const sourceVideoRef = useRef<HTMLVideoElement | null>(null)
  const [sourceTime, setSourceTime] = useState(0)
  const [sourceDur, setSourceDur] = useState(0)
  const [detecting, setDetecting] = useState(false)
  // Pending capture range on the source view (in/out in source seconds). Hoisted
  // here so the AddStepMenu / EditorToolbar capture entry points share it.
  const [captureRange, setCaptureRange] = useState<{ in: number; out: number } | null>(null)
  const [captureBusy, setCaptureBusy] = useState(false)
  useEffect(() => { setCaptureRange(null) }, [activeAssetId])
  // Editor-only preview zoom (does not affect published output). Pinch on a
  // touchpad (ctrl+wheel) zooms continuously via wheelRef on the canvas <main>.
  const { zoom, setZoom, zoomIn, zoomOut, scale, wheelRef } = useViewportZoom()
  const [activeIndex, setActiveIndex] = useState(0)
  // Intro / Outro page editing (shared with the Standard editor).
  const [pageMode, setPageMode] = useState<'intro' | 'outro' | null>(null)
  const [otherDemos, setOtherDemos] = useState<DemoListItem[]>([])
  // Coordinate-overlay authoring (hotspot/tooltip/zoom/text/media) — the same
  // surface Standard demos use, so Video Mix steps carry the same elements.
  const [tool, setTool] = useState<EditorTool>('select')
  const [toolbarOpen, setToolbarOpen] = useState(true)
  const [guides, setGuides] = useState(false)
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null)
  // Top-bar gear dialog + sharing modal ("saved" = a dirty doc was saved on open).
  const [settingsOpen, setSettingsOpen] = useState(false)
  // Per-step autoplay dialog (opened from a step card's "⋯" menu).
  const [autoplayIdx, setAutoplayIdx] = useState<number | null>(null)
  const [shareOpen, setShareOpen] = useState<{ savedNote: boolean } | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // In-editor capture overlay (opened by "Capture Now" via ?capture=1, or Add step).
  const [captureOpen, setCaptureOpen] = useState(() => params.get('capture') === '1')
  // Floating "Add step" menu (bottom button appends: at === null; an insert
  // zone between cards carries its flat insertion index) + the library picker.
  const [addMenu, setAddMenu] = useState<{ at: number | null } | null>(null)
  const [libraryOpen, setLibraryOpen] = useState(false)
  // Step-rail drag-and-drop reordering.
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  // Collapsed rail sections (editor-only view state).
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set())
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0) // playhead, PLAYED seconds within the step (gaps excluded)
  // Duration reported by the clip <video> itself — fallback for the timeline's
  // source-context rendering when the asset was stored without one.
  const [stepVideoDur, setStepVideoDur] = useState(0)
  // Selected timeline segment ("part") — targeted by the speed/zoom/delete
  // actions and by the canvas zoom box. Validity is re-derived every render so
  // undo/redo can never leave a dangling id.
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null)
  // Set when playback should keep running into the step we're about to select
  // (end-of-step continuation while the demo's autoplay option is on).
  const continuePlaybackRef = useRef(false)
  // Active segment id during playback — playbackRate is only touched when the
  // playhead crosses into a different segment (setting it every tick stutters).
  const activeSegIdRef = useRef<string | null>(null)

  // Whole-document undo/redo ({demo, steps}), shared with the Standard editor.
  // The hook's time-window coalescer keeps live trim drags (a steps update per
  // pointermove) down to a single history entry.
  const doc = useMemo(() => (demo ? { demo, steps } : null), [demo, steps])
  const applyDoc = useCallback((d: { demo: Demo; steps: DemoStep[] }) => {
    setDemo(d.demo)
    setSteps(d.steps)
    setDirty(true)
    setActiveIndex((i) => Math.min(i, Math.max(0, d.steps.length - 1)))
    setSelectedElementId(null)
  }, [])
  const { undo, redo, canUndo, canRedo, skipNext } = useDocHistory(doc, applyDoc)

  useEffect(() => {
    if (!supabase || !id) {
      setLoading(false)
      return
    }
    getDemo(supabase, id)
      .then((d) => {
        if (d) {
          const { steps, ...meta } = d
          setDemo(meta)
          setSteps(steps.map((s) => ({ ...s, media_kind: s.media_kind ?? 'still' })))
          const a = meta.assets ?? []
          setAssets(a)
          setActiveAssetId(a[0]?.id ?? null)
          // Land on a step if there are any, otherwise on a source to detect from.
          setCanvasView(steps.length > 0 ? 'step' : 'source')
        }
      })
      .finally(() => setLoading(false))
  }, [id])

  const activeAsset = assets.find((a) => a.id === activeAssetId) ?? assets[0] ?? null
  const showSource = !pageMode && canvasView === 'source' && !!activeAsset
  const activeStep = pageMode || showSource ? undefined : steps[activeIndex]

  // Other demos for the exit-card "link a demo" picker.
  useEffect(() => {
    if (!supabase || !user) return
    listDemos(supabase, user).then(setOtherDemos).catch(() => { /* non-fatal */ })
  }, [user])
  const isClip = activeStep?.media_kind === 'clip' && !!activeStep?.clip?.src

  // Full length of the active clip's source recording: the matching asset's
  // probed duration, else what the clip <video> reports. Lets the timeline show
  // the un-trimmed source so the handles can extend the clip outward.
  const clipSourceDur = useMemo(() => {
    const src = activeStep?.clip?.src
    if (!src) return null
    const a = assets.find((x) => x.url === src)
    if (a?.duration && a.duration > 0) return a.duration
    return Number.isFinite(stepVideoDur) && stepVideoDur > 0 ? stepVideoDur : null
  }, [activeStep?.clip?.src, assets, stepVideoDur])

  // End-of-step continuation: advance to the next step and keep playing. Gated
  // on the finishing step's autoplay override, falling back to the demo-level
  // option (mirrors the published player).
  const continueToNextStep = useCallback(() => {
    if (!(steps[activeIndex]?.clip?.autoplay ?? demo?.autoplay ?? true)) return
    if (activeIndex >= steps.length - 1) return
    continuePlaybackRef.current = true
    setActiveIndex(activeIndex + 1)
    setCanvasView('step')
    setSelectedElementId(null)
  }, [demo?.autoplay, activeIndex, steps])

  // Pending post-roll continuation (a clip's custom delay after its end).
  const postRollRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clearPostRoll = useCallback(() => {
    if (postRollRef.current) { clearTimeout(postRollRef.current); postRollRef.current = null }
  }, [])
  // Modal element currently pausing canvas playback (pause once per window
  // entry; cleared when the playhead leaves the window or the step changes).
  const modalPauseRef = useRef<string | null>(null)
  useEffect(() => () => clearPostRoll(), [clearPostRoll])

  // Reset/sync the <video> when the active clip step changes.
  useEffect(() => {
    setPlaying(false)
    setCurrent(0)
    setSelectedSegmentId(null)
    activeSegIdRef.current = null
    modalPauseRef.current = null
    clearPostRoll()
    const cont = continuePlaybackRef.current
    continuePlaybackRef.current = false
    const v = videoRef.current
    if (v && isClip && activeStep?.clip) {
      const seg0 = segmentsOf(activeStep)[0]
      v.playbackRate = segmentSpeed(activeStep, seg0)
      v.muted = !!activeStep.clip.muted
      const seek = () => {
        try { v.currentTime = seg0.start } catch { /* not ready */ }
        if (cont) v.play().catch(() => { /* autoplay blocked — user resumes manually */ })
      }
      if (v.readyState >= 1) seek()
      else v.addEventListener('loadedmetadata', seek, { once: true })
    } else if (cont && activeStep?.media_kind === 'still') {
      // Continuation across a still: hold it like the player would, then move on.
      const timer = setTimeout(() => continueToNextStep(), Math.max(0.5, activeStep.clip?.hold ?? 3) * 1000)
      return () => clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStep?.id])

  // Keep playbackRate / mute live with the clip controls and segment edits.
  useEffect(() => {
    const v = videoRef.current
    if (v && isClip && activeStep?.clip) {
      const seg = segmentAtPlayed(activeStep, sourceToPlayed(activeStep, v.currentTime)) ?? segmentsOf(activeStep)[0]
      activeSegIdRef.current = seg.id
      v.playbackRate = segmentSpeed(activeStep, seg)
      v.muted = !!activeStep.clip.muted
    }
  }, [activeStep, activeStep?.clip, isClip])

  // Sync playbackRate (and the boundary-switch cache) to the segment at an
  // absolute source time — called from every playback entry point so a replay
  // or a seek never starts on a stale rate.
  const applyRateAt = useCallback((v: HTMLVideoElement, step: DemoStep, absT: number) => {
    const seg = segmentAtSource(step, absT) ?? segmentsOf(step)[0]
    activeSegIdRef.current = seg.id
    v.playbackRate = segmentSpeed(step, seg)
  }, [])

  const togglePlay = useCallback(() => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) {
      if (isClip && activeStep?.clip) {
        const segs = segmentsOf(activeStep)
        // Play from the end restarts the step.
        if (v.currentTime >= segs[segs.length - 1].end - 0.05) {
          try { v.currentTime = segs[0].start } catch { /* not ready */ }
          setCurrent(0)
        }
        applyRateAt(v, activeStep, v.currentTime)
      }
      v.play()
      setPlaying(true)
    } else {
      v.pause()
      setPlaying(false)
    }
  }, [isClip, activeStep, applyRateAt])

  // Segment walk: skip over gaps, switch playbackRate at segment boundaries,
  // surface the PLAYED playhead, and stop (or continue to the next step) at the
  // end of the last segment.
  const onTimeUpdate = useCallback(() => {
    const v = videoRef.current
    if (!v || !activeStep?.clip || activeStep.media_kind !== 'clip') return
    const segs = segmentsOf(activeStep)
    const t = v.currentTime
    // A timed gate (modal, or a region element with Pause video on) owns its
    // window: pause once when playback enters it so the author reviews it in
    // place (mirrors the published player). Pressing play again inside the
    // window doesn't re-pause — the ref guards until the playhead leaves the
    // window, so scrubbing stays free.
    const played = sourceToPlayed(activeStep, t)
    const gate = activeStep.hotspots.find((el) => {
      const k = elementKind(el)
      const gating = k === 'mediaModal' || k === 'textModal' || (isRegionElement(el) && el.pauseClip === true)
      return gating && elementVisibleAt(el, played, true)
    })
    if (gate) {
      if (modalPauseRef.current !== gate.id && !v.paused) {
        modalPauseRef.current = gate.id
        v.pause()
        setPlaying(false)
        setCurrent(played)
        return
      }
    } else {
      modalPauseRef.current = null
    }
    if (t >= segs[segs.length - 1].end - 0.03) {
      const wasPlaying = !v.paused
      v.pause()
      setPlaying(false)
      setCurrent(clipLen(activeStep))
      if (wasPlaying) {
        // Custom delay = post-roll pause after the clip's end, then continue.
        const post = (activeStep.clip?.hold ?? 0) * 1000
        if (post > 0) {
          clearPostRoll()
          postRollRef.current = setTimeout(() => { postRollRef.current = null; continueToNextStep() }, post)
        } else {
          continueToNextStep()
        }
      }
      return
    }
    // Playhead back inside the clip (seek/replay) cancels a pending post-roll.
    if (postRollRef.current) clearPostRoll()
    const seg = segs.find((s) => t >= s.start - 1e-6 && t < s.end) ?? null
    if (!seg) {
      const next = segs.find((s) => t < s.start)
      if (next) { try { v.currentTime = next.start } catch { /* not ready */ } }
      return
    }
    if (activeSegIdRef.current !== seg.id) {
      activeSegIdRef.current = seg.id
      v.playbackRate = segmentSpeed(activeStep, seg)
    }
    setCurrent(sourceToPlayed(activeStep, t))
  }, [activeStep, continueToNextStep, clearPostRoll])

  const seekToFraction = useCallback((frac: number) => {
    const v = videoRef.current
    if (!v || !activeStep?.clip) return
    const len = clipLen(activeStep)
    const played = Math.max(0, Math.min(1, frac)) * len
    const target = Math.min(played, Math.max(0, len - 0.05))
    v.currentTime = playedToSource(activeStep, target)
    applyRateAt(v, activeStep, v.currentTime)
    setCurrent(target)
  }, [activeStep, applyRateAt])

  // Timeline seek in PLAYED seconds. Stops just short of the end — landing
  // exactly on it would read as "step finished" in `onTimeUpdate`.
  const seekToClipT = useCallback((playedT: number) => {
    const v = videoRef.current
    if (!v || !activeStep?.clip) return
    const len = clipLen(activeStep)
    const target = Math.max(0, Math.min(Math.max(0, len - 0.05), playedT))
    v.currentTime = playedToSource(activeStep, target)
    applyRateAt(v, activeStep, v.currentTime)
    setCurrent(target)
  }, [activeStep, applyRateAt])

  const updateStep = useCallback(
    (patch: Partial<DemoStep>) => {
      setSteps((prev) => prev.map((s, i) => (i === activeIndex ? { ...s, ...patch } : s)))
      setDirty(true)
    },
    [activeIndex],
  )

  const setKind = useCallback(
    (kind: MediaKind) => updateStep({ media_kind: kind }),
    [updateStep],
  )

  // StepCanvas hands back the whole step (it mutates hotspots/zoom immutably).
  const replaceActiveStep = useCallback(
    (next: DemoStep) => {
      setSteps((prev) => prev.map((s, i) => (i === activeIndex ? next : s)))
      setDirty(true)
    },
    [activeIndex],
  )

  // Patch a single element on the active step (used by the timeline timing pill).
  const patchElement = useCallback(
    (elId: string, patch: Partial<StepElement>) => {
      setSteps((prev) =>
        prev.map((s, i) =>
          i === activeIndex ? { ...s, hotspots: s.hotspots.map((h) => (h.id === elId ? { ...h, ...patch } : h)) } : s,
        ),
      )
      setDirty(true)
    },
    [activeIndex],
  )

  // Default timing for a new element on a clip: start at the current playhead,
  // run for up to 3s (clamped to the remaining clip), rounded to 0.1s.
  const defaultTiming = useCallback((): { at: number; duration: number } => {
    const len = activeStep ? clipLen(activeStep) : 0
    const r2 = (n: number) => Math.round(n * 10) / 10
    const at = Math.max(0, Math.min(current, Math.max(0, len - 0.5)))
    return { at: r2(at), duration: r2(Math.max(1, Math.min(3, len - at))) }
  }, [activeStep, current])

  const insertModal = useCallback(
    (type: 'mediaModal' | 'textModal') => {
      if (!activeStep) return
      const el: StepElement = {
        type,
        id: crypto.randomUUID(),
        x: 0.2, y: 0.18, w: 0.6, h: 0.64,
        modal: { title: '', body: '', button: t('studio.done') },
        ...(type === 'mediaModal' ? { media: { kind: 'image', fill: 100 } } : {}),
        // On a clip, bind the element to the current playhead so it appears in the
        // timeline and only shows around that moment.
        ...(isClip ? defaultTiming() : {}),
      }
      replaceActiveStep({ ...activeStep, hotspots: [...activeStep.hotspots, el] })
      setSelectedElementId(el.id)
    },
    [activeStep, replaceActiveStep, t, isClip, defaultTiming],
  )

  // StepCanvas creates hotspots/tooltips without timing; on a clip step, stamp
  // any freshly-added element with the current playhead so it lands on the
  // timeline and becomes time-bound (issues 1 & 2).
  const onCanvasChange = useCallback(
    (next: DemoStep) => {
      if (!isClip || !activeStep) { replaceActiveStep(next); return }
      const prevIds = new Set(activeStep.hotspots.map((h) => h.id))
      const timing = defaultTiming()
      replaceActiveStep({
        ...next,
        hotspots: next.hotspots.map((h) =>
          !prevIds.has(h.id) && h.at == null && h.duration == null ? { ...h, ...timing } : h,
        ),
      })
    },
    [isClip, activeStep, defaultTiming, replaceActiveStep],
  )

  // Timed elements show only while the playhead is inside their window —
  // paused, scrubbing or playing — so elements stacked at similar canvas spots
  // for different moments don't fight for selection. Untimed elements are
  // always on, and the selected element stays visible via StepCanvas so it's
  // still editable from anywhere on the timeline.
  const hideElement = useCallback(
    (el: StepElement) => isClip && !elementVisibleAt(el, current, true),
    [isClip, current],
  )

  const pickTool = useCallback(
    (tl: EditorTool) => {
      if (tl === 'text') { insertModal('textModal'); setTool('select'); return }
      if (tl === 'media') { insertModal('mediaModal'); setTool('select'); return }
      setSelectedElementId(null)
      setTool(tl)
    },
    [insertModal],
  )

  // Selected segment, re-derived so undo/redo can never leave a dangling id.
  const selectedSegment = useMemo(() => {
    if (!activeStep || !isClip || !selectedSegmentId) return null
    return segmentsOf(activeStep).find((s) => s.id === selectedSegmentId) ?? null
  }, [activeStep, isClip, selectedSegmentId])

  // Segment under the playhead — the zoom box shows a segment's region only
  // while the playhead is inside its window.
  const playheadSegment = useMemo(
    () => (activeStep && isClip ? segmentAtPlayed(activeStep, current) : null),
    [activeStep, isClip, current],
  )

  // Zoom toggle target: the selected segment when there is one, else the
  // legacy whole-step zoom.
  const toggleZoom = useCallback(() => {
    if (!activeStep) return
    if (isClip && selectedSegment) {
      replaceActiveStep(setSegmentZoom(activeStep, selectedSegment.id, selectedSegment.zoom ? undefined : defaultZoomRegion()))
      return
    }
    const prev = activeStep.zoom ?? { enabled: false }
    const enabled = !(prev.enabled ?? false)
    const region = enabled && !prev.region ? defaultZoomRegion() : prev.region
    replaceActiveStep({ ...activeStep, zoom: { ...prev, enabled, region } })
  }, [activeStep, isClip, selectedSegment, replaceActiveStep])

  // Playback zoom preview: while the clip plays, the canvas video carries the
  // same transform the published player would apply for the playhead's segment
  // (per-part zoom, falling back to legacy step zoom). Paused → null, so the
  // canvas stays the untransformed authoring surface.
  const playbackZoom = useMemo(
    () => (playing && isClip && activeStep ? computeZoom(activeStep, playheadSegment) : null),
    [playing, isClip, activeStep, playheadSegment],
  )

  // Canvas zoom-box target: selected segment first, else the segment under the
  // playhead when it has a zoom of its own, else legacy step.zoom (undefined).
  const zoomOverride = useMemo(() => {
    if (!activeStep || !isClip) return undefined
    const target = selectedSegment ?? (playheadSegment?.zoom ? playheadSegment : null)
    if (!target) return undefined
    const targetId = target.id
    return {
      region: target.zoom ?? null,
      onChange: (r: ZoomRegion | null) => replaceActiveStep(setSegmentZoom(activeStep, targetId, r ?? undefined)),
    }
  }, [activeStep, isClip, selectedSegment, playheadSegment, replaceActiveStep])

  const deleteElementById = useCallback(
    (elId: string) => {
      if (!activeStep) return
      replaceActiveStep({ ...activeStep, hotspots: activeStep.hotspots.filter((h) => h.id !== elId) })
      setSelectedElementId((cur) => (cur === elId ? null : cur))
    },
    [activeStep, replaceActiveStep],
  )

  const deleteSelectedEl = useCallback(() => {
    if (selectedElementId) deleteElementById(selectedElementId)
  }, [selectedElementId, deleteElementById])

  const patchClip = useCallback(
    (p: Record<string, unknown>) => updateStep({ clip: { ...(activeStep?.clip ?? {}), ...p } }),
    [activeStep, updateStep],
  )

  // Live trim from the timeline handles. Applies the recomputed step and scrubs
  // the video to the moving edge so the user sees the frame they're trimming to.
  const handleTrim = useCallback(
    (next: DemoStep, side: 'in' | 'out') => {
      replaceActiveStep(next)
      const v = videoRef.current
      if (v && next.clip && next.media_kind === 'clip') {
        const segs = segmentsOf(next)
        // Seek just short of the end — landing on it would read as "finished".
        const target = side === 'in' ? segs[0].start : Math.max(segs[0].start, segs[segs.length - 1].end - 0.05)
        try { v.currentTime = target } catch { /* not ready */ }
        setCurrent(sourceToPlayed(next, target))
      }
    },
    [replaceActiveStep],
  )

  // Regenerate the step's poster from its (new) first frame. Async and matched
  // by id so a concurrent reorder can't mis-target the patch; not an undo entry.
  const refreshPoster = useCallback(
    (s: DemoStep) => {
      if (!s.clip?.src || !supabase || !user || !demo) return
      const stepId = s.id
      extractFrameAt(s.clip.src, s.clip.in ?? 0)
        .then((frame) => uploadScreenshot(supabase!, user, demo.id, stepId, frame.blob))
        .then((url) => {
          skipNext() // background poster upload isn't a user edit
          setSteps((prev) => prev.map((p) => (p.id === stepId ? { ...p, image_url: url } : p)))
          setDirty(true)
        })
        .catch(() => { /* keep the previous poster */ })
    },
    [user, demo, skipNext],
  )

  // Timeline segment edit (split / delete range / per-part speed & zoom): the
  // step is replaced in place; the playhead stays on the same footage when it
  // survived the edit, and the poster refreshes when the first frame moved.
  const onEditStep = useCallback(
    (next: DemoStep) => {
      const prev = activeStep
      replaceActiveStep(next)
      const v = videoRef.current
      if (v && next.media_kind === 'clip' && next.clip) {
        const len = clipLen(next)
        const played = Math.min(sourceToPlayed(next, v.currentTime), Math.max(0, len - 0.05))
        try { v.currentTime = playedToSource(next, played) } catch { /* not ready */ }
        setCurrent(played)
      }
      if (prev && Math.abs((next.clip?.in ?? 0) - (prev.clip?.in ?? 0)) > 0.5) refreshPoster(next)
    },
    [activeStep, replaceActiveStep, refreshPoster],
  )

  const setClipSpeed = useCallback((sp: number) => { patchClip({ speed: sp }) }, [patchClip])

  // Playback keyboard shortcuts (clip steps): Space/K play-pause, ←/→ scrub ∓1s,
  // M mute. Disabled while previewing, on a page, or when typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (preview || pageMode || !isClip) return
      const el = e.target as HTMLElement | null
      const tag = el?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || el?.isContentEditable) return
      const v = videoRef.current
      const key = e.key.toLowerCase()
      if (e.code === 'Space' || key === 'k') {
        e.preventDefault()
        togglePlay()
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        if (!v || !activeStep?.clip) return
        e.preventDefault()
        // Scrub in the played domain so ±1s hops over deleted gaps.
        const len = clipLen(activeStep)
        const played = sourceToPlayed(activeStep, v.currentTime)
        const target = Math.max(0, Math.min(Math.max(0, len - 0.05), played + (e.key === 'ArrowRight' ? 1 : -1)))
        v.currentTime = playedToSource(activeStep, target)
        applyRateAt(v, activeStep, v.currentTime)
        setCurrent(target)
      } else if (key === 'm') {
        e.preventDefault()
        patchClip({ muted: !activeStep?.clip?.muted })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [preview, pageMode, isClip, activeStep, togglePlay, patchClip, applyRateAt])

  // Intro / Outro pages (shared model + page editor with the Standard editor).
  const updateIntro = useCallback((patch: Partial<IntroCard>) => {
    setDemo((prev) => (prev ? { ...prev, intro: { enabled: prev.intro?.enabled ?? false, ...prev.intro, ...patch } } : prev))
    setDirty(true)
  }, [])
  const updateOutro = useCallback((patch: Partial<ExitCard>) => {
    setDemo((prev) => (prev ? { ...prev, outro: { enabled: prev.outro?.enabled ?? false, ...prev.outro, ...patch } } : prev))
    setDirty(true)
  }, [])
  const selectPage = useCallback((mode: 'intro' | 'outro') => {
    setPageMode(mode)
    setSelectedElementId(null)
  }, [])
  const patchMeta = useCallback((patch: Partial<Demo>) => {
    setDemo((prev) => (prev ? { ...prev, ...patch } : prev))
    setDirty(true)
  }, [])

  // Demo settings → Style: clear per-element overrides so every element
  // follows the demo-level style (undo-able via doc history).
  const applyStyleToAllElements = useCallback(() => {
    setSteps((prev) =>
      prev.map((s) => ({ ...s, hotspots: s.hotspots.map((h) => ({ ...h, color: undefined, beaconStyle: undefined })) })),
    )
    setDirty(true)
  }, [])

  const uploadMedia = useCallback(
    async (file: File) => {
      if (!supabase || !user || !demo) throw new Error('Not ready')
      return uploadElementMedia(supabase, user, demo.id, file)
    },
    [user, demo],
  )

  // Element-media uploads land in the user's Library and the element
  // references the asset's URL; page hero/logo uploads stay demo-scoped.
  const uploadMediaToLibrary = useCallback(
    async (file: File) => {
      if (!supabase || !user) throw new Error('Not ready')
      return (await createAsset(supabase, user, file)).url
    },
    [user],
  )

  // Which modal element the Library media picker is choosing for; null = closed.
  const [mediaPickFor, setMediaPickFor] = useState<string | null>(null)
  const applyPickedMedia = useCallback(
    (asset: LibraryAsset) => {
      if (!mediaPickFor) return
      const el = activeStep?.hotspots.find((h) => h.id === mediaPickFor)
      patchElement(mediaPickFor, {
        media: { ...(el?.media ?? {}), url: asset.url, kind: asset.kind === 'video' ? ('video' as const) : ('image' as const) },
      })
      setMediaPickFor(null)
    },
    [mediaPickFor, activeStep, patchElement],
  )

  const selectStep = useCallback((i: number) => {
    setActiveIndex(i)
    setCanvasView('step')
    setPageMode(null)
    setSelectedElementId(null)
    setTool('select')
  }, [])

  const selectAsset = useCallback((assetId: string) => {
    setActiveAssetId(assetId)
    setCanvasView('source')
    setPageMode(null)
    setSelectedElementId(null)
    setTool('select')
  }, [])

  // ── Step management (delete / duplicate / drag-reorder) ─────────────────────
  // All mutate local state + mark dirty; Save persists the whole array via
  // replaceSteps (which re-numbers positions by array order).
  const deleteStep = useCallback((i: number) => {
    setSteps((prev) => prev.filter((_, idx) => idx !== i))
    setActiveIndex((cur) => (cur > i ? cur - 1 : cur === i ? Math.max(0, i - 1) : cur))
    setSelectedElementId(null)
    setDirty(true)
  }, [])

  const duplicateStep = useCallback((i: number) => {
    setSteps((prev) => {
      const src = prev[i]
      if (!src) return prev
      const copy: DemoStep = {
        ...src,
        id: crypto.randomUUID(),
        hotspots: src.hotspots.map((h) => ({ ...h, id: crypto.randomUUID() })),
        clip: src.clip
          ? { ...src.clip, ...(src.clip.segments ? { segments: src.clip.segments.map((sg) => ({ ...sg, id: crypto.randomUUID() })) } : {}) }
          : src.clip,
      }
      return [...prev.slice(0, i + 1), copy, ...prev.slice(i + 1)]
    })
    setActiveIndex(i + 1)
    setCanvasView('step')
    setSelectedElementId(null)
    setDirty(true)
  }, [])

  // ⇧R: rotate the selected element's card to the next side clockwise (same
  // action as the rotate icon on the card and the inspector position picker).
  const rotateSelectedCard = useCallback(() => {
    if (!activeStep || !selectedElementId) return
    const el = activeStep.hotspots.find((h) => h.id === selectedElementId)
    if (!el || !isRegionElement(el)) return
    const { side } = resolvePlacement(el.card?.placement, el.x + el.w / 2, el.y + el.h / 2)
    const card = { ...(el.card ?? {}), placement: rotatePlacement(el.card?.placement, side), x: undefined, y: undefined }
    setSteps((prev) => prev.map((s, i) => (i === activeIndex ? { ...s, hotspots: s.hotspots.map((h) => (h.id === el.id ? { ...h, card } : h)) } : s)))
    setDirty(true)
  }, [activeStep, selectedElementId, activeIndex])

  // Delete/Backspace: selected element first; on stills (no timeline) fall back
  // to the whole step. Clip steps without an element selection are handled by
  // the timeline (selected part/range → step), so we stay out of its way here.
  // ⇧R rotates the selected element's card.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const rotate = e.shiftKey && e.key.toLowerCase() === 'r'
      if (e.key !== 'Delete' && e.key !== 'Backspace' && !rotate) return
      if (preview || pageMode || settingsOpen || shareOpen || libraryOpen || autoplayIdx != null) return
      const el = e.target as HTMLElement | null
      const tag = el?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return
      if (rotate) {
        if (selectedElementId) {
          e.preventDefault()
          rotateSelectedCard()
        }
        return
      }
      if (selectedElementId) {
        e.preventDefault()
        deleteSelectedEl()
      } else if (!isClip && activeStep) {
        e.preventDefault()
        deleteStep(activeIndex)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [preview, pageMode, settingsOpen, shareOpen, libraryOpen, autoplayIdx, isClip, activeStep, activeIndex, selectedElementId, deleteSelectedEl, deleteStep, rotateSelectedCard])

  // Drag-reorder. The dragged step adopts the drop target's section before the
  // reflow — without that, cross-section drops would snap straight back.
  const moveStep = useCallback((from: number, to: number) => {
    if (!demo || from === to || from < 0 || to < 0 || from >= steps.length || to >= steps.length) return
    const activeId = steps[activeIndex]?.id
    const next = [...steps]
    const [m] = next.splice(from, 1)
    next.splice(to, 0, { ...m, section_id: steps[to].section_id })
    const reflowed = reflowSteps(next, demo.sections)
    setSteps(reflowed)
    const newActive = activeId ? reflowed.findIndex((s) => s.id === activeId) : -1
    if (newActive >= 0) setActiveIndex(newActive)
    setDirty(true)
  }, [demo, steps, activeIndex])

  // ── Rail sections (same editor-only grouping as the Standard editor) ────────
  const addSection = useCallback(() => {
    setDemo((prev) => {
      if (!prev) return prev
      const section: SectionMeta = { id: crypto.randomUUID(), name: `Section ${prev.sections.length + 1}` }
      return { ...prev, sections: [...prev.sections, section] }
    })
    setDirty(true)
  }, [])

  const renameSection = useCallback((sectionId: string, name: string) => {
    setDemo((prev) =>
      prev ? { ...prev, sections: prev.sections.map((s) => (s.id === sectionId ? { ...s, name } : s)) } : prev,
    )
    setDirty(true)
  }, [])

  // Delete a section; its steps fall back to "Ungrouped".
  const deleteSection = useCallback((sectionId: string) => {
    if (!demo) return
    const sections = demo.sections.filter((s) => s.id !== sectionId)
    const activeId = steps[activeIndex]?.id
    const cleared = steps.map((s) => (s.section_id === sectionId ? { ...s, section_id: undefined } : s))
    const reflowed = reflowSteps(cleared, sections)
    setDemo({ ...demo, sections })
    setSteps(reflowed)
    const newActive = reflowed.findIndex((s) => s.id === activeId)
    if (newActive >= 0) setActiveIndex(newActive)
    setDirty(true)
  }, [demo, steps, activeIndex])

  // Per-step autoplay override from the "⋯" menu dialog (one undo entry).
  const applyStepAutoplay = useCallback((index: number, patch: StepAutoplayPatch, applyAll: boolean) => {
    setSteps((prev) => prev.map((s, i) => (applyAll || i === index ? applyAutoplayPatch(s, patch) : s)))
    setDirty(true)
  }, [])

  // Reassign a step to a section from the card's dropdown (same as the Standard
  // editor), then reflow so array order matches grouping.
  const assignStep = useCallback((index: number, sectionId: string | undefined) => {
    if (!demo) return
    const activeId = steps[activeIndex]?.id
    const updated = steps.map((s, i) => (i === index ? { ...s, section_id: sectionId } : s))
    const reflowed = reflowSteps(updated, demo.sections)
    setSteps(reflowed)
    const newActive = reflowed.findIndex((s) => s.id === activeId)
    if (newActive >= 0) setActiveIndex(newActive)
    setDirty(true)
  }, [demo, steps, activeIndex])

  // Dropping a dragged step card onto a section header assigns it to that
  // section (the only way into an empty section, since cards are the usual
  // drop targets).
  const dropOnSection = useCallback((sectionId: string | undefined) => {
    if (dragIndex === null || !demo) return
    const activeId = steps[activeIndex]?.id
    const updated = steps.map((s, i) => (i === dragIndex ? { ...s, section_id: sectionId } : s))
    const reflowed = reflowSteps(updated, demo.sections)
    setSteps(reflowed)
    const newActive = activeId ? reflowed.findIndex((s) => s.id === activeId) : -1
    if (newActive >= 0) setActiveIndex(newActive)
    setDirty(true)
  }, [dragIndex, demo, steps, activeIndex])

  // Append + persist steps in one place (Video Mix has no section reflow).
  const persistSteps = useCallback(
    async (next: DemoStep[]) => {
      if (!supabase || !demo) return
      await replaceSteps(supabase, demo.id, next)
      skipNext() // persisted captures aren't undoable (matches the Standard editor)
      setSteps(next)
    },
    [demo, skipNext],
  )

  const save = useCallback(async () => {
    if (!supabase || !demo) return
    setSaving(true)
    setError(null)
    try {
      await updateDemo(supabase, demo.id, {
        title: demo.title,
        description: demo.description ?? null,
        status: demo.status,
        intro: demo.intro ?? null,
        outro: demo.outro ?? null,
        sections: demo.sections,
        tour: demo.tour ?? null,
        tags: demo.tags ?? [],
        autoplay: demo.autoplay ?? true,
        style: demo.style ?? null,
      })
      await replaceSteps(supabase, demo.id, steps)
      setDirty(false)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }, [demo, steps])

  // Top-bar Share: persist any pending edits first (the recipient should see
  // what the author sees), then open the sharing modal.
  const openShare = useCallback(async () => {
    const didSave = dirty
    if (dirty) await save()
    setShareOpen({ savedNote: didSave })
  }, [dirty, save])

  const clearCaptureFlag = useCallback(() => {
    if (id && params.get('capture')) router.replace(`/studio/edit?id=${id}`)
  }, [id, params, router])

  // Captured frames arrive as ready-to-store steps; append and persist them.
  const onCaptured = useCallback(
    async (newSteps: DemoStep[]) => {
      if (!supabase || !demo) return
      const firstNew = steps.length
      await persistSteps([...steps, ...newSteps])
      setActiveIndex(firstNew)
      setCanvasView('step')
      setCaptureOpen(false)
      clearCaptureFlag()
    },
    [demo, steps, persistSteps, clearCaptureFlag],
  )

  // A captured source recording becomes a demo asset; persist + select it.
  const onAssetCaptured = useCallback(
    async (asset: DemoAsset) => {
      if (!supabase || !demo) return
      const named = { ...asset, name: asset.name ?? t('studio.vmSourceN', { n: assets.length + 1 }) }
      const next = [...assets, named]
      setAssets(next)
      setActiveAssetId(named.id)
      setCanvasView('source')
      await updateDemo(supabase, demo.id, { assets: next })
      setCaptureOpen(false)
      clearCaptureFlag()
    },
    [assets, demo, t, clearCaptureFlag],
  )

  // Add an existing Library video as a source (no re-upload — reuse its URL). The
  // demo gets a fresh DemoAsset pointing at the library file; onAssetCaptured
  // persists + selects it just like a freshly recorded source.
  const addFromLibrary = useCallback((a: LibraryAsset) => {
    const asset: DemoAsset = {
      id: crypto.randomUUID(),
      url: a.url,
      duration: a.duration ?? 0,
      width: a.width ?? 0,
      height: a.height ?? 0,
      createdAt: new Date().toISOString(),
    }
    onAssetCaptured(asset)
  }, [onAssetCaptured])

  // Back from capture: a demo with no steps AND no sources is an abandoned draft.
  const onAbandonCapture = useCallback(async () => {
    if (steps.length === 0 && assets.length === 0 && supabase && demo) {
      await deleteDemo(supabase, demo.id)
      router.push('/studio/record')
      return
    }
    setCaptureOpen(false)
    clearCaptureFlag()
  }, [steps.length, assets.length, demo, router, clearCaptureFlag])

  // Source metadata: keep `sourceDur` current and seed a default capture range
  // the first time a source's length is known.
  const onSourceMeta = useCallback((d: number) => {
    const dur = Number.isFinite(d) && d > 0 ? d : activeAsset?.duration || 0
    setSourceDur(dur)
    if (dur > 0) setCaptureRange((r) => r ?? { in: 0, out: Math.min(8, dur) })
  }, [activeAsset])

  // Splice freshly-built steps into the array at `at` (default: append). Steps
  // inserted between cards inherit the section they land in; replaceSteps
  // renumbers positions by array order on persist.
  const insertNewSteps = useCallback(async (newSteps: DemoStep[], at?: number) => {
    const idx = Math.min(at ?? steps.length, steps.length)
    const sectionId = at != null ? steps[idx]?.section_id ?? steps[idx - 1]?.section_id : undefined
    const stamped = sectionId ? newSteps.map((s) => ({ ...s, section_id: sectionId })) : newSteps
    await persistSteps([...steps.slice(0, idx), ...stamped, ...steps.slice(idx)])
    setActiveIndex(idx)
    setCanvasView('step')
  }, [steps, persistSteps])

  // Capture an exact [inT, outT] range of the active source as a new clip step.
  // The poster is a frame grabbed at the range start.
  const captureRangeAsStep = useCallback(async (inT: number, outT: number, at?: number) => {
    if (!supabase || !demo || !activeAsset || !user) return
    setError(null)
    setCaptureBusy(true)
    try {
      const frame = await extractFrameAt(activeAsset.url, inT)
      const newSteps = await framesToSteps(supabase, user!, demo.id, [{ ...frame, timestamp: inT, outTimestamp: outT }], {
        mode: 'video',
        videoUrl: activeAsset.url,
        videoDuration: activeAsset.duration || sourceDur || undefined,
        startPosition: steps.length,
      })
      await insertNewSteps(newSteps, at)
    } catch (e) {
      setError(errorMessage(e, 'Could not add a step from the video.'))
    } finally {
      setCaptureBusy(false)
    }
  }, [demo, activeAsset, sourceDur, steps, user, insertNewSteps])

  // Manual step (Add-step menu / toolbar scissors): on the source view use the
  // marked range; elsewhere cut playhead → +5s (capped at the source end).
  const addStepFromPlayhead = useCallback(async (at?: number) => {
    if (!activeAsset) return
    if (captureRange && canvasView === 'source') {
      await captureRangeAsStep(captureRange.in, captureRange.out, at)
      return
    }
    const dur = sourceDur || activeAsset.duration || 0
    const cur = sourceVideoRef.current?.currentTime ?? sourceTime
    await captureRangeAsStep(cur, dur > 0 ? Math.max(Math.min(cur + 5, dur), cur + 0.5) : cur + 5, at)
  }, [activeAsset, captureRange, canvasView, sourceDur, sourceTime, captureRangeAsStep])

  // Auto-detect: scene-sample the source into clip steps split at screen changes.
  const autoDetect = useCallback(async (at?: number) => {
    if (!supabase || !demo || !activeAsset || !user) return
    setDetecting(true)
    setError(null)
    try {
      const frames = await autoSampleFrames(activeAsset.url)
      const newSteps = await framesToSteps(supabase, user!, demo.id, frames, {
        mode: 'video',
        videoUrl: activeAsset.url,
        videoDuration: activeAsset.duration,
        startPosition: steps.length,
      })
      await insertNewSteps(newSteps, at)
    } catch (e) {
      setError(errorMessage(e, 'Could not auto-detect steps.'))
    } finally {
      setDetecting(false)
    }
  }, [demo, activeAsset, steps, user, insertNewSteps])

  // Wall-clock total as the viewer experiences it (speed- and gap-aware).
  const totalDuration = useMemo(() => steps.reduce((sum, s) => sum + wallLen(s), 0), [steps])

  // Add-step menu contents; `at` is the insertion index (null = append). Shared
  // by the bottom button and the insert zones between cards.
  const addMenuSections = useCallback((at: number | null) => [
    {
      items: [
        { icon: <ClipIcon />, title: t('studio.vmAddClip'), sub: t('studio.vmAddClipDesc'), onClick: () => { addStepFromPlayhead(at ?? undefined); setAddMenu(null) }, disabled: !activeAsset },
        { icon: <DetectIcon />, title: t('studio.vmAutoDetectMenu'), sub: t('studio.vmAutoDetectDesc'), onClick: () => { autoDetect(at ?? undefined); setAddMenu(null) }, disabled: !activeAsset },
      ],
    },
    {
      label: t('studio.vmSourceSection'),
      items: [
        { icon: <LibIcon />, title: t('studio.vmFromLibrary'), sub: t('studio.vmFromLibraryDesc'), onClick: () => { setLibraryOpen(true); setAddMenu(null) } },
        { icon: <RecordIcon />, title: t('studio.vmRecordSource'), sub: t('studio.vmRecordSourceDesc'), onClick: () => { setCaptureOpen(true); setAddMenu(null) } },
      ],
    },
  ], [t, activeAsset, addStepFromPlayhead, autoDetect])

  if (loading) return <div className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</div>
  if (!demo) {
    return (
      <div className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>
        {t('studio.demoNotFound')}{' '}
        <button onClick={() => router.push('/studio/demos')} style={{ color: 'var(--primary)' }}>{t('studio.backToDemos')}</button>
      </div>
    )
  }

  if (preview) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: '1px solid var(--border)' }}>
          <span className="font-semibold" style={{ color: 'var(--text)' }}>{demo.title}</span>
          <button onClick={() => setPreview(false)} className="px-3 py-1.5 rounded-md text-sm font-medium" style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}>
            {t('studio.exitPreview')}
          </button>
        </div>
        <div className="flex-1 min-h-0">
          <DemoPlayer steps={steps} title={demo.title} intro={demo.intro} outro={demo.outro} sections={demo.sections} tour={demo.tour} autoplay={demo.autoplay ?? true} initialIndex={activeIndex} demoStyle={demo.style} />
        </div>
      </div>
    )
  }

  return (
    <div className="cs-app relative flex flex-col h-full" style={{ color: 'var(--text)', background: 'var(--panel-2)' }}>
      {/* Top bar (shared with the Standard editor) */}
      <EditorTopBar
        title={demo.title}
        onTitleChange={(v) => patchMeta({ title: v })}
        badgeLabel={t('studio.ndVideo')}
        tool={tool}
        onBack={() => router.push('/studio/demos')}
        onOpenSettings={() => setSettingsOpen(true)}
        onAddElement={(k) => pickTool(k)}
        zoomEnabled={selectedSegment ? !!selectedSegment.zoom : !!activeStep?.zoom?.enabled}
        zoomAvailable={!pageMode && !showSource && !!activeStep}
        onToggleZoom={toggleZoom}
        guides={guides}
        onToggleGuides={() => setGuides((g) => !g)}
        onUndo={undo}
        canUndo={canUndo}
        onRedo={redo}
        canRedo={canRedo}
        toolbarOpen={toolbarOpen}
        onToggleToolbar={() => setToolbarOpen((o) => !o)}
        onPreview={() => setPreview(true)}
        onShare={openShare}
        saving={saving}
        dirty={dirty}
        onSave={save}
      />

      <div className="flex flex-1 min-h-0">
        {/* Sources + Steps rail */}
        <aside className="shrink-0 flex flex-col" style={{ width: 274, background: 'var(--panel)', borderRight: '1px solid var(--border)' }}>
          {/* Sources section — shared with the Standard editor */}
          <SourcesList
            assets={assets}
            activeAssetId={activeAsset?.id ?? null}
            active={showSource}
            onSelect={selectAsset}
            onAdd={() => setCaptureOpen(true)}
          />

          {/* Steps section */}
          <div className="flex items-center px-4 pt-4 pb-3">
            <SecLabel>{t('studio.steps')}</SecLabel>
            <div className="flex-1" />
            <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>{fmt(totalDuration)} {t('studio.vmTotal')}</span>
          </div>
          <div className="flex-1 overflow-y-auto px-3.5 pb-3.5 flex flex-col gap-2">
            {/* + Section — top of the rail, right under the sources block. */}
            <button
              onClick={addSection}
              className="flex items-center justify-center gap-1.5 py-2 rounded-lg text-[12px] font-semibold transition-colors shrink-0"
              style={{ color: 'var(--text-muted)', border: '1px dashed var(--border)' }}
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text)'; e.currentTarget.style.borderColor = 'var(--text-dim)' }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.borderColor = 'var(--border)' }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5v14" /></svg>
              {t('studio.section')}
            </button>
            <PageCard
              title={t('studio.introPage')}
              sub={t('studio.introHero')}
              tone="intro"
              active={pageMode === 'intro'}
              enabled={!!demo.intro?.enabled}
              onClick={() => selectPage('intro')}
              onToggle={() => updateIntro({ enabled: !demo.intro?.enabled })}
            />
            {steps.length === 0 && (
              <p className="text-xs px-1" style={{ color: 'var(--text-muted)' }}>{t('studio.noSteps')}</p>
            )}
            {groupSteps(steps, demo.sections).map((group) => {
              const key = group.section?.id ?? '__ungrouped__'
              const isCollapsed = group.section ? collapsedSections.has(group.section.id) : false
              return (
                <div key={key} className="flex flex-col gap-2 shrink-0">
                  {demo.sections.length > 0 && (
                    <div
                      onDragOver={(e) => { if (dragIndex !== null) e.preventDefault() }}
                      onDrop={(e) => { e.preventDefault(); dropOnSection(group.section?.id); setDragIndex(null); setDropIndex(null) }}
                    >
                      <SectionHeaderRow
                        section={group.section}
                        count={group.items.length}
                        collapsed={isCollapsed}
                        onToggleCollapse={() => group.section && setCollapsedSections((prev) => {
                          const next = new Set(prev)
                          next.has(group.section!.id) ? next.delete(group.section!.id) : next.add(group.section!.id)
                          return next
                        })}
                        onRename={(name) => group.section && renameSection(group.section.id, name)}
                        onDelete={() => group.section && deleteSection(group.section.id)}
                      />
                    </div>
                  )}
                  {!isCollapsed && group.items.map(({ step: s, index: i }, posInGroup) => {
                    const still = s.media_kind === 'still'
                    const sel = canvasView === 'step' && i === activeIndex
                    const isDropTarget = dropIndex === i && dragIndex !== null && dragIndex !== i
                    return (
                      <Fragment key={s.id}>
                      <InsertStepZone onClick={() => setAddMenu({ at: i })}>
                        {addMenu?.at === i && <AddStepMenu onClose={() => setAddMenu(null)} sections={addMenuSections(i)} />}
                      </InsertStepZone>
                      <div
                        draggable
                        onDragStart={(e) => { setDragIndex(i); e.dataTransfer.effectAllowed = 'move' }}
                        onDragOver={(e) => { e.preventDefault(); if (dragIndex !== null && dragIndex !== i) setDropIndex(i) }}
                        onDrop={(e) => { e.preventDefault(); if (dragIndex !== null) moveStep(dragIndex, i); setDragIndex(null); setDropIndex(null) }}
                        onDragEnd={() => { setDragIndex(null); setDropIndex(null) }}
                        onClick={() => selectStep(i)}
                        title={t('studio.vmDragToReorder')}
                        className="group/step relative shrink-0 text-left rounded-xl overflow-hidden cursor-pointer"
                        style={{ background: 'var(--panel)', border: `1.5px solid ${isDropTarget ? 'var(--primary)' : sel ? 'var(--primary)' : 'var(--border)'}`, boxShadow: sel ? 'var(--sh-md)' : 'var(--sh-sm)', opacity: dragIndex === i ? 0.4 : 1 }}
                      >
                        <span
                          className="absolute z-10 flex items-center gap-1 font-mono"
                          style={{ top: 7, right: 7, fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 6, color: still ? 'var(--text)' : '#fff', background: still ? 'var(--panel)' : 'rgba(20,33,61,0.82)', border: still ? '1px solid var(--border)' : 'none' }}
                        >
                          {still ? t('studio.vmStill') : fmt(wallLen(s))}
                        </span>
                        <div className="relative" style={{ aspectRatio: '16/10', background: 'var(--surface)' }}>
                          {s.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={s.image_url} alt={s.title || `Step ${i + 1}`} className="w-full h-full object-cover" draggable={false} />
                          ) : null}
                          <span className="absolute z-10 grid place-items-center font-mono" style={{ top: 6, left: 6, width: 18, height: 18, borderRadius: 6, fontSize: 10, fontWeight: 800, color: '#fff', background: 'var(--primary)' }}>{i + 1}</span>
                          {/* hover controls — shared with the Standard rail */}
                          <RailStepControls
                            hoverClass="group-hover/step:opacity-100"
                            canUp={posInGroup > 0}
                            canDown={posInGroup < group.items.length - 1}
                            onMoveUp={() => moveStep(i, i - 1)}
                            onMoveDown={() => moveStep(i, i + 1)}
                            sections={demo.sections}
                            sectionId={s.section_id}
                            onAssign={(sid) => assignStep(i, sid)}
                            onDuplicate={() => duplicateStep(i)}
                            onAutoplay={() => setAutoplayIdx(i)}
                            autoplaySub={autoplaySummary(s, t)}
                            onDelete={() => deleteStep(i)}
                          />
                        </div>
                        <div className="px-2 pt-1.5 pb-1.5 text-xs font-bold truncate">{s.title || t('studio.stepN', { n: i + 1 })}</div>
                      </div>
                      </Fragment>
                    )
                  })}
                </div>
              )
            })}
            {steps.length > 0 && (
              <InsertStepZone onClick={() => setAddMenu({ at: steps.length })}>
                {addMenu?.at === steps.length && <AddStepMenu onClose={() => setAddMenu(null)} sections={addMenuSections(steps.length)} />}
              </InsertStepZone>
            )}
            <PageCard
              title={t('studio.outroPage')}
              sub={t('studio.outroCta')}
              tone="outro"
              active={pageMode === 'outro'}
              enabled={!!demo.outro?.enabled}
              onClick={() => selectPage('outro')}
              onToggle={() => updateOutro({ enabled: !demo.outro?.enabled })}
            />
          </div>
          <div className="p-3.5 relative" style={{ borderTop: '1px solid var(--border)' }}>
            {addMenu !== null && addMenu.at === null && (
              <AddStepMenu onClose={() => setAddMenu(null)} sections={addMenuSections(null)} />
            )}
            <button
              onClick={() => setAddMenu((m) => (m ? null : { at: null }))}
              className="w-full flex items-center justify-center gap-2 font-bold text-sm"
              style={{ border: '1.5px solid var(--primary-border)', background: 'var(--primary-soft)', color: 'var(--primary-ink)', padding: 11, borderRadius: 12 }}
            >
              + {t('studio.addStep')}
            </button>
          </div>
        </aside>

        {/* Tool column — its own space so the palette never covers the canvas
            (consistent with the Standard editor). */}
        {activeStep && !pageMode && toolbarOpen && (
          <div className="shrink-0 flex flex-col items-center justify-center" style={{ width: 56, borderRight: '1px solid var(--border)', background: 'var(--panel)' }}>
            <EditorToolbar
              tool={tool}
              onTool={pickTool}
              zoomEnabled={selectedSegment ? !!selectedSegment.zoom : (activeStep.zoom?.enabled ?? false)}
              onToggleZoom={toggleZoom}
              canDelete={!!selectedElementId}
              onDelete={deleteSelectedEl}
              onCaptureClip={() => addStepFromPlayhead()}
              captureClipDisabled={!activeAsset}
              mediaKind={activeStep.media_kind ?? 'still'}
              onToggleKind={() => setKind(activeStep.media_kind === 'still' ? 'clip' : 'still')}
            />
          </div>
        )}

        {/* Center: page editor, or canvas + timeline */}
        <div className="flex-1 min-w-0 flex flex-col">
          {pageMode ? (
            <PagePreview mode={pageMode} demo={demo} editable onUpdateIntro={updateIntro} onUpdateOutro={updateOutro} user={user} onUploadMedia={uploadMedia} />
          ) : (
          <>
          {/* Children center via auto margins, not flex alignment: auto margins
              collapse when content overflows so the top stays scrollable
              instead of being clipped above the viewport. */}
          <main ref={wheelRef} className="flex-1 min-h-0 relative flex" style={{ padding: '30px 34px', overflow: 'auto' }}>
            {/* Editor-only display zoom */}
            {(showSource || activeStep) && (
              <div className="absolute z-30" style={{ top: 12, right: 16 }}>
                <ViewportZoomControl zoom={zoom} onZoom={setZoom} onZoomIn={zoomIn} onZoomOut={zoomOut} />
              </div>
            )}

            {showSource && activeAsset ? (
              // Source capture view — play the recording, mark a range, cut steps.
              <div className="w-full m-auto flex justify-center" style={{ transform: scale === null ? undefined : `scale(${scale})`, transformOrigin: 'top center' }}>
                <SourceCapturePanel
                  asset={activeAsset}
                  steps={steps}
                  detecting={detecting}
                  capturing={captureBusy}
                  videoRef={sourceVideoRef}
                  sourceTime={sourceTime}
                  sourceDur={sourceDur}
                  range={captureRange}
                  onRangeChange={setCaptureRange}
                  onTimeUpdate={setSourceTime}
                  onLoadedMetadata={onSourceMeta}
                  onAutoDetect={() => autoDetect()}
                  onCapture={() => addStepFromPlayhead()}
                  onSelectStep={selectStep}
                />
              </div>
            ) : !activeStep ? (
              <div className="text-center m-auto">
                <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  {assets.length === 0 ? t('studio.vmNoSourcesBody') : t('studio.noSteps')}
                </div>
                {assets.length === 0 && (
                  <button onClick={() => setCaptureOpen(true)} className="btn btn-primary mt-3">+ {t('studio.vmAddSource')}</button>
                )}
              </div>
            ) : (
              // A step is selected. Both still and clip use StepCanvas so the floating
              // toolbar and on-screen elements are available; a clip layers its <video>
              // (and control bar) as the canvas underlay.
              <div className="relative w-full h-full" style={{ transform: scale === null ? undefined : `scale(${scale})`, transformOrigin: 'top center' }}>
                <StepCanvas
                  step={activeStep}
                  tool={tool}
                  selectedElementId={selectedElementId}
                  onSelectElement={setSelectedElementId}
                  onChange={onCanvasChange}
                  onDeleteElement={deleteElementById}
                  onEditElement={(elId) => setSelectedElementId(elId)}
                  hideElement={hideElement}
                  zoomOverride={zoomOverride}
                  playbackZoomActive={!!playbackZoom}
                  demoStyle={demo.style}
                  stepIndex={activeIndex}
                  stepTotal={steps.length}
                  sections={demo.sections}
                  stepIsClip={isClip}
                  onUploadMedia={uploadMediaToLibrary}
                  onRequestModalMedia={setMediaPickFor}
                  underlay={isClip ? (
                    <>
                      {/* Zoom layer: while playing, carries the same transform the
                          published player applies for the playhead's part. */}
                      <div
                        className="absolute inset-0"
                        style={{
                          transformOrigin: '0 0',
                          transform: playbackZoom ? `translate(${playbackZoom.tx}%, ${playbackZoom.ty}%) scale(${playbackZoom.scale})` : undefined,
                          transition: 'transform 600ms cubic-bezier(.4,0,.2,1)',
                          willChange: 'transform',
                        }}
                      >
                        {
                          // eslint-disable-next-line jsx-a11y/media-has-caption
                          <video
                            ref={videoRef}
                            src={activeStep.clip!.src}
                            poster={activeStep.image_url || undefined}
                            onTimeUpdate={onTimeUpdate}
                            onLoadedMetadata={(e) => { const d = e.currentTarget.duration; setStepVideoDur(Number.isFinite(d) && d > 0 ? d : 0) }}
                            onPlay={() => setPlaying(true)}
                            onPause={() => setPlaying(false)}
                            className="w-full h-full object-contain"
                          />
                        }
                      </div>
                      {/* Control bar re-enables pointer events over the non-interactive underlay. */}
                      <div className="absolute left-0 right-0 bottom-0" style={{ padding: '12px 16px', background: 'linear-gradient(transparent, rgba(0,0,0,0.55))', pointerEvents: 'auto' }}>
                        <div
                          onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); seekToFraction((e.clientX - r.left) / r.width) }}
                          style={{ height: 4, borderRadius: 9, background: 'rgba(255,255,255,0.22)', position: 'relative', marginBottom: 11, cursor: 'pointer' }}
                        >
                          <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(100, (current / clipLen(activeStep)) * 100)}%`, background: 'var(--primary)', borderRadius: 9 }} />
                        </div>
                        <div className="flex items-center gap-3.5" style={{ color: '#fff' }}>
                          <button onClick={togglePlay} style={{ color: '#fff', display: 'inline-flex' }} aria-label={playing ? 'Pause' : 'Play'}>
                            {playing ? <PauseIcon /> : <PlayIcon />}
                          </button>
                          <span className="font-mono" style={{ fontSize: 12, color: 'rgba(255,255,255,0.85)' }}>{fmt(current)} / {fmt(clipLen(activeStep))}</span>
                          <div className="flex-1" />
                          <span className="font-mono" style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: 'rgba(255,255,255,0.16)' }}>{segmentSpeed(activeStep, playheadSegment)}×</span>
                        </div>
                      </div>
                    </>
                  ) : undefined}
                />
              </div>
            )}

            {/* Layout guides (thirds + center), same overlay as the Standard editor. */}
            {guides && !showSource && activeStep && (
              <div className="absolute inset-0 pointer-events-none z-20" aria-hidden>
                <div className="absolute top-0 bottom-0 left-1/2 w-px" style={{ background: 'var(--primary-border)' }} />
                <div className="absolute left-0 right-0 top-1/2 h-px" style={{ background: 'var(--primary-border)' }} />
                <div className="absolute top-0 bottom-0 left-1/3 w-px" style={{ background: 'var(--border)' }} />
                <div className="absolute top-0 bottom-0 left-2/3 w-px" style={{ background: 'var(--border)' }} />
                <div className="absolute left-0 right-0 top-1/3 h-px" style={{ background: 'var(--border)' }} />
                <div className="absolute left-0 right-0 top-2/3 h-px" style={{ background: 'var(--border)' }} />
              </div>
            )}
          </main>

          {/* Timeline dock */}
          {activeStep && (
            <VideoMixTimeline
              step={activeStep}
              isClip={isClip}
              sourceDur={clipSourceDur}
              current={current}
              title={activeStep.title || t('studio.stepN', { n: activeIndex + 1 })}
              selectedElementId={selectedElementId}
              selectedSegmentId={selectedSegmentId}
              onSeek={seekToClipT}
              onSelectElement={setSelectedElementId}
              onSelectSegment={setSelectedSegmentId}
              onPatchElement={patchElement}
              onTrim={handleTrim}
              onEditStep={onEditStep}
              onSetDefaultSpeed={setClipSpeed}
              onDeleteStep={() => { if (!settingsOpen && !shareOpen && !libraryOpen) deleteStep(activeIndex) }}
            />
          )}
          </>
          )}
        </div>

        {/* Right panel */}
        <aside className="shrink-0 flex flex-col overflow-y-auto" style={{ width: 328, background: 'var(--panel)', borderLeft: '1px solid var(--border)' }}>
          {pageMode ? (
            <PageSettings
              mode={pageMode}
              demo={demo}
              otherDemos={otherDemos}
              user={user}
              onUpdateIntro={updateIntro}
              onUpdateOutro={updateOutro}
              onUploadMedia={uploadMedia}
            />
          ) : showSource ? (
            <div className="p-5 flex flex-col gap-4">
              <SecLabel>{t('studio.vmCreateSteps')}</SecLabel>
              <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <div className="flex items-center gap-2 mb-2">
                  <span className="grid place-items-center" style={{ width: 26, height: 26, borderRadius: 7, background: 'var(--primary-soft)', color: 'var(--primary-ink)' }}><FilmIcon /></span>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>{t('studio.autoDetect')}</span>
                </div>
                <p style={{ margin: '0 0 12px', fontSize: 12, lineHeight: 1.5, color: 'var(--text-muted)' }}>{t('studio.vmDetectHelp')}</p>
                <button onClick={() => autoDetect()} disabled={detecting} className="btn btn-primary w-full">
                  {detecting ? t('studio.autoDetecting') : t('studio.autoDetect')}
                </button>
              </div>
              <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>{t('studio.vmCaptureRangeTitle')}</div>
                <p style={{ margin: '0 0 12px', fontSize: 12, lineHeight: 1.5, color: 'var(--text-muted)' }}>{t('studio.vmCaptureHelp')}</p>
                <button onClick={() => addStepFromPlayhead()} disabled={captureBusy || !captureRange} className="btn btn-ghost w-full disabled:opacity-50">
                  {captureBusy ? t('studio.vmCapturing') : t('studio.vmCaptureAsStep')}
                </button>
              </div>
              {error && <p style={{ fontSize: 12, color: 'var(--rose)' }}>{error}</p>}
            </div>
          ) : activeStep ? (
            <>
              {/* Step type */}
              <div style={{ borderBottom: '1px solid var(--border)', padding: '16px 18px' }}>
                <SecLabel>{t('studio.vmStepType')}</SecLabel>
                <div className="mt-3"><Seg
                  value={activeStep.media_kind ?? 'still'}
                  onChange={(v) => setKind(v as MediaKind)}
                  options={[{ value: 'clip', label: t('studio.vmVideoClip') }, { value: 'still', label: t('studio.vmStillFrame') }]}
                /></div>
                <p className="mt-3" style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  {activeStep.media_kind === 'still' ? t('studio.vmStillHint') : t('studio.vmClipHint')}
                </p>
              </div>

              {/* Clip controls / still note */}
              {activeStep.media_kind !== 'still' ? (
                <Section title={t('studio.vmClip')}>
                  <div className="flex flex-col gap-3.5">
                    <div>
                      <FieldLabel>{t('studio.vmTrim')}</FieldLabel>
                      <div className="flex items-center gap-2.5">
                        {/* Routed through the trim helpers (not raw patchClip) so element
                            timings shift/clamp with the new range, same as the handles. */}
                        <TimeField label={t('studio.vmIn')} seconds={activeStep.clip?.in ?? 0} onCommit={(sec) => replaceActiveStep(trimClipIn(activeStep, sec))} />
                        <TimeField label={t('studio.vmOut')} seconds={activeStep.clip?.out ?? 30} onCommit={(sec) => replaceActiveStep(trimClipOut(activeStep, sec))} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
                        <span>{t('studio.vmDefaultSpeed')}</span><span className="font-mono" style={{ color: 'var(--text)' }}>{activeStep.clip?.speed ?? 1}×</span>
                      </div>
                      <div className="flex gap-1.5 flex-wrap">
                        {SPEEDS.map((sp) => {
                          const on = (activeStep.clip?.speed ?? 1) === sp
                          return (
                            <button key={sp} onClick={() => patchClip({ speed: sp })} className="font-mono" style={{ fontSize: 12, fontWeight: 700, padding: '6px 11px', borderRadius: 8, border: `1.5px solid ${on ? 'var(--primary)' : 'var(--border)'}`, background: on ? 'var(--primary-softer)' : 'transparent', color: on ? 'var(--primary-ink)' : 'var(--text-muted)' }}>{sp}×</button>
                          )
                        })}
                      </div>
                      {segmentsOf(activeStep).some((sg) => sg.speed != null && sg.speed !== (activeStep.clip?.speed ?? 1)) && (
                        <p style={{ margin: '8px 0 0', fontSize: 11.5, color: 'var(--text-dim)' }}>{t('studio.vmSpeedOverridesHint')}</p>
                      )}
                    </div>
                    {!!activeStep.clip?.segments?.length && (
                      <div className="flex items-center gap-2.5">
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', flex: 1 }}>
                          {t('studio.vmSegments')}
                          <span className="font-mono" style={{ marginLeft: 8, color: 'var(--text)' }}>
                            {t('studio.vmSegmentCount', { count: activeStep.clip.segments.length })}
                          </span>
                        </span>
                        <button
                          onClick={() => { setSelectedSegmentId(null); onEditStep(clearSegments(activeStep)) }}
                          className="btn btn-ghost btn-sm"
                        >
                          {t('studio.vmClearSegments')}
                        </button>
                      </div>
                    )}
                    <Toggle on={!!activeStep.clip?.muted} onClick={() => patchClip({ muted: !activeStep.clip?.muted })} label={t('studio.vmMute')} />
                  </div>
                </Section>
              ) : (
                <div style={{ borderBottom: '1px solid var(--border)', padding: '16px 18px' }}>
                  <div className="flex gap-2.5 items-start" style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '11px 13px' }}>
                    <span>{t('studio.vmStillNote')}</span>
                  </div>
                  <div className="flex items-center gap-2.5 mt-3">
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', flex: 1 }}>{t('studio.vmHold')}</span>
                    <input value={`${activeStep.clip?.hold ?? 3}`} onChange={(e) => patchClip({ hold: parseFloat(e.target.value) || 0 })} className="input font-mono text-center" style={{ width: 88, padding: '8px 10px' }} />
                  </div>
                </div>
              )}

              {/* Element inspector — shared with the Standard editor so annotations
                  (spotlight / tooltip / text / media) are consistent. On a clip,
                  the Element section gains an "Appears at / Duration" timing block. */}
              <PropertiesPanel
                demo={demo}
                step={activeStep}
                steps={steps}
                selectedElementId={selectedElementId}
                onChangeStep={replaceActiveStep}
                onSelectElement={setSelectedElementId}
                onUploadMedia={uploadMediaToLibrary}
                onPickFromLibrary={selectedElementId ? () => setMediaPickFor(selectedElementId) : undefined}
              />
            </>
          ) : (
            <div className="p-5 text-sm" style={{ color: 'var(--text-muted)' }}>{t('studio.selectStepToEdit')}</div>
          )}

          <div className="p-4 mt-auto" style={{ borderTop: '1px solid var(--border)' }}>
            <DemoPublishBar demo={demo} saving={saving} dirty={dirty} onChange={patchMeta} />
            {error && <p className="mt-2" style={{ fontSize: 12, color: 'var(--rose)' }}>{error}</p>}
          </div>
        </aside>
      </div>

      {captureOpen && user && (
        <EditorCaptureOverlay
          demo={demo}
          user={user}
          startPosition={steps.length}
          onCaptured={onCaptured}
          onAssetCaptured={onAssetCaptured}
          onAbandon={onAbandonCapture}
        />
      )}

      {libraryOpen && user && (
        <LibrarySourcePicker
          user={user}
          onPick={(a) => { addFromLibrary(a); setLibraryOpen(false) }}
          onClose={() => setLibraryOpen(false)}
        />
      )}

      <DemoSettingsDialog demo={demo} open={settingsOpen} onClose={() => setSettingsOpen(false)} onPatchMeta={patchMeta} onApplyStyleToAll={applyStyleToAllElements} />

      {mediaPickFor && user && (
        <LibraryMediaPicker user={user} onPick={applyPickedMedia} onClose={() => setMediaPickFor(null)} />
      )}

      {autoplayIdx != null && steps[autoplayIdx] && (
        <StepAutoplayDialog
          step={steps[autoplayIdx]}
          onClose={() => setAutoplayIdx(null)}
          onSave={(patch, applyAll) => applyStepAutoplay(autoplayIdx, patch, applyAll)}
        />
      )}

      {shareOpen && user && (
        <ShareDialog
          target={{ kind: 'demo', demoId: demo.id, title: demo.title }}
          user={user}
          savedNote={shareOpen.savedNote}
          initialTab={demo.status === 'published' ? 'external' : 'colleagues'}
          allowExternal={demo.status === 'published'}
          onClose={() => setShareOpen(null)}
        />
      )}
    </div>
  )
}

/* Add-step menu icons (Video Mix) */
const ClipIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><line x1="20" y1="4" x2="8.12" y2="15.88" /><line x1="14.47" y1="14.48" x2="20" y2="20" /><line x1="8.12" y1="8.12" x2="12" y2="12" /></svg>
const DetectIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" /><path d="M8 12h8" /></svg>
const LibIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7h18v13H3z" /><path d="M8 7V4h8v3" /></svg>
const RecordIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="14" height="16" rx="2" /><path d="m22 8-6 4 6 4z" /></svg>


// ── small presentational helpers ─────────────────────────────────────────────
function FilmIcon() { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" /></svg> }
function PlayIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg> }
function PauseIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h3v14H7zM14 5h3v14h-3z" /></svg> }
function SecLabel({ children }: { children: ReactNode }) {
  return <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>{children}</span>
}
function FieldLabel({ children }: { children: ReactNode }) {
  return <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>{children}</div>
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <div className="flex items-center px-4.5 pt-3.5 pb-3" style={{ padding: '15px 18px 13px' }}><SecLabel>{title}</SecLabel></div>
      <div style={{ padding: '0 18px 18px' }}>{children}</div>
    </div>
  )
}
function Seg({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div className="flex gap-1 p-1" style={{ borderRadius: 11, background: 'var(--surface)', border: '1px solid var(--border)' }}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button key={o.value} onClick={() => onChange(o.value)} className="flex-1 text-center" style={{ padding: '7px 0', borderRadius: 8, fontSize: 12, fontWeight: on ? 700 : 600, background: on ? 'var(--panel)' : 'transparent', color: on ? 'var(--text)' : 'var(--text-muted)', boxShadow: on ? 'var(--sh-sm)' : 'none' }}>{o.label}</button>
        )
      })}
    </div>
  )
}
function LabeledInput({ label, value, onChange, mono }: { label: string; value: string; onChange: (v: string) => void; mono?: boolean }) {
  return (
    <span className="flex-1 flex flex-col gap-1">
      <span style={{ fontSize: 10.5, color: 'var(--text-dim)', fontWeight: 600 }}>{label}</span>
      <input className={`input ${mono ? 'font-mono' : ''}`} style={{ padding: '8px 10px' }} value={value} onChange={(e) => onChange(e.target.value)} />
    </span>
  )
}
/** Keep the typed draft until blur/Enter so `0:14` and `14` are not rewritten mid-keystroke. */
function TimeField({ label, seconds, onCommit }: { label: string; seconds: number; onCommit: (sec: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? fmt(seconds)
  const commit = () => {
    if (draft == null) return
    onCommit(parse(draft))
    setDraft(null)
  }
  return (
    <span className="flex-1 flex flex-col gap-1">
      <span style={{ fontSize: 10.5, color: 'var(--text-dim)', fontWeight: 600 }}>{label}</span>
      <input
        className="input font-mono"
        style={{ padding: '8px 10px' }}
        value={shown}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
      />
    </span>
  )
}
function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} className="flex items-center gap-2.5">
      <span style={{ width: 34, height: 20, borderRadius: 99, background: on ? 'var(--primary)' : 'var(--surface-hover)', border: '1px solid var(--border)', position: 'relative', flexShrink: 0 }}>
        <span style={{ position: 'absolute', top: 2, left: on ? 16 : 2, width: 16, height: 16, borderRadius: 99, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.2)', transition: '0.15s' }} />
      </span>
      <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>{label}</span>
    </button>
  )
}
