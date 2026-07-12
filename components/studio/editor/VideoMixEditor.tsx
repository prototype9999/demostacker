'use client'

import { useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import { deleteDemo, getDemo, listDemos, replaceSteps, updateDemo, errorMessage } from '@/lib/studio/demo-service'
import { framesToSteps, uploadElementMedia, uploadScreenshot } from '@/lib/studio/storage'
import { autoSampleFrames, extractFrameAt } from '@/lib/studio/frame-extraction'
import { SPEEDS, clipLen, fmt, parse, trimClipIn, trimClipOut } from '@/lib/studio/clip-ops'
import type { Demo, DemoStep, DemoAsset, DemoListItem, MediaKind, StepElement, IntroCard, ExitCard } from '@/lib/studio/types'
import { defaultZoomRegion, elementVisibleAt } from '@/lib/studio/types'
import VideoMixTimeline from '@/components/studio/editor/VideoMixTimeline'
import DemoPlayer from '@/components/studio/player/DemoPlayer'
import DemoPublishBar from '@/components/studio/editor/DemoPublishBar'
import StepCanvas from '@/components/studio/editor/StepCanvas'
import EditorToolbar, { type EditorTool } from '@/components/studio/editor/EditorToolbar'
import EditorCaptureOverlay from '@/components/studio/capture/EditorCaptureOverlay'
import PropertiesPanel from '@/components/studio/editor/PropertiesPanel'
import { PagePreview, PageSettings } from '@/components/studio/editor/PageEditor'
import AddStepMenu from '@/components/studio/editor/AddStepMenu'
import LibrarySourcePicker from '@/components/studio/editor/LibrarySourcePicker'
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
  // Editor-only preview zoom (does not affect published output).
  const [displayScale, setDisplayScale] = useState<'fit' | '125' | '150'>('fit')
  const [activeIndex, setActiveIndex] = useState(0)
  // Intro / Outro page editing (shared with the Standard editor).
  const [pageMode, setPageMode] = useState<'intro' | 'outro' | null>(null)
  const [otherDemos, setOtherDemos] = useState<DemoListItem[]>([])
  // Coordinate-overlay authoring (hotspot/tooltip/zoom/text/media) — the same
  // surface Standard demos use, so Video Mix steps carry the same elements.
  const [tool, setTool] = useState<EditorTool>('select')
  const [toolbarOpen, setToolbarOpen] = useState(true)
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // In-editor capture overlay (opened by "Capture Now" via ?capture=1, or Add step).
  const [captureOpen, setCaptureOpen] = useState(() => params.get('capture') === '1')
  // Floating "Add step" menu + the "From library" source picker it can open.
  const [addOpen, setAddOpen] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  // Step-rail drag-and-drop reordering.
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0) // playhead, seconds from clip start
  // Duration reported by the clip <video> itself — fallback for the timeline's
  // source-context rendering when the asset was stored without one.
  const [stepVideoDur, setStepVideoDur] = useState(0)

  // Steps-only undo for destructive timeline edits (trim / split / cut / delete).
  // Explicitly pushed before each operation — a snapshot-on-every-change effect
  // (the Standard editor's approach) would flood the stack during live trim drags.
  const stepsRef = useRef<DemoStep[]>([])
  useEffect(() => { stepsRef.current = steps }, [steps])
  const undoStack = useRef<DemoStep[][]>([])
  const pushUndo = useCallback(() => {
    undoStack.current.push(stepsRef.current)
    if (undoStack.current.length > 30) undoStack.current.shift()
  }, [])
  const undo = useCallback(() => {
    const prev = undoStack.current.pop()
    if (!prev) return
    setSteps(prev)
    setDirty(true)
    setActiveIndex((i) => Math.min(i, Math.max(0, prev.length - 1)))
    setSelectedElementId(null)
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || e.shiftKey) return
      const el = e.target as HTMLElement | null
      const tag = el?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || el?.isContentEditable) return // keep native text undo
      e.preventDefault()
      undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo])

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

  // Reset/sync the <video> when the active clip step changes.
  useEffect(() => {
    setPlaying(false)
    setCurrent(0)
    const v = videoRef.current
    if (v && isClip && activeStep?.clip) {
      v.playbackRate = activeStep.clip.speed ?? 1
      v.muted = !!activeStep.clip.muted
      const at = activeStep.clip.in ?? 0
      const seek = () => { try { v.currentTime = at } catch { /* not ready */ } }
      if (v.readyState >= 1) seek()
      else v.addEventListener('loadedmetadata', seek, { once: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStep?.id])

  // Keep playbackRate / mute live with the clip controls.
  useEffect(() => {
    const v = videoRef.current
    if (v && isClip && activeStep?.clip) {
      v.playbackRate = activeStep.clip.speed ?? 1
      v.muted = !!activeStep.clip.muted
    }
  }, [activeStep?.clip?.speed, activeStep?.clip?.muted, isClip])

  const togglePlay = useCallback(() => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) { v.play(); setPlaying(true) } else { v.pause(); setPlaying(false) }
  }, [])

  // Loop within the trimmed [in, out] range and surface the relative playhead.
  const onTimeUpdate = useCallback(() => {
    const v = videoRef.current
    if (!v || !activeStep?.clip) return
    const inT = activeStep.clip.in ?? 0
    const outT = activeStep.clip.out ?? v.duration
    if (v.currentTime >= outT) { v.currentTime = inT }
    setCurrent(Math.max(0, v.currentTime - inT))
  }, [activeStep?.clip])

  const seekToFraction = useCallback((frac: number) => {
    const v = videoRef.current
    if (!v || !activeStep?.clip) return
    const inT = activeStep.clip.in ?? 0
    const len = clipLen(activeStep)
    v.currentTime = inT + Math.max(0, Math.min(1, frac)) * len
    setCurrent(Math.max(0, v.currentTime - inT))
  }, [activeStep])

  // Timeline seek in clip-relative seconds. Stops just short of the out point —
  // landing exactly on it would make `onTimeUpdate` loop back to the start.
  const seekToClipT = useCallback((clipT: number) => {
    const v = videoRef.current
    if (!v || !activeStep?.clip) return
    const inT = activeStep.clip.in ?? 0
    const len = clipLen(activeStep)
    v.currentTime = inT + Math.max(0, Math.min(Math.max(0, len - 0.05), clipT))
    setCurrent(Math.max(0, v.currentTime - inT))
  }, [activeStep])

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
        color: '#FA7A05',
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

  // While a clip plays, hide elements outside their timing window on the canvas
  // (the selected element stays visible via StepCanvas so it's still editable).
  const hideElement = useCallback(
    (el: StepElement) => isClip && playing && !elementVisibleAt(el, current, true),
    [isClip, playing, current],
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

  const toggleZoom = useCallback(() => {
    if (!activeStep) return
    const prev = activeStep.zoom ?? { enabled: false }
    const enabled = !(prev.enabled ?? false)
    const region = enabled && !prev.region ? defaultZoomRegion() : prev.region
    replaceActiveStep({ ...activeStep, zoom: { ...prev, enabled, region } })
  }, [activeStep, replaceActiveStep])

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
      const c = next.clip
      if (v && c && next.media_kind === 'clip') {
        const inT = c.in ?? 0
        // Seek just short of the out point — landing on it would loop back to `in`.
        const target = side === 'in' ? inT : Math.max(inT, (c.out ?? inT + 1) - 0.05)
        try { v.currentTime = target } catch { /* not ready */ }
        setCurrent(Math.max(0, target - inT))
      }
    },
    [replaceActiveStep],
  )

  // Apply a split / cut / trim-to-selection: replace the active step with the
  // resulting piece(s) and select the one at `selectOffset`. Fresh pieces keep the
  // original poster until their real thumbnail is extracted + uploaded (async,
  // matched by id so a concurrent reorder can't mis-target the patch).
  const applyClipEdit = useCallback(
    (replacement: DemoStep[], selectOffset: number) => {
      if (replacement.length === 0) return
      pushUndo()
      const prevIds = new Set(steps.map((s) => s.id))
      const next = [...steps.slice(0, activeIndex), ...replacement, ...steps.slice(activeIndex + 1)]
      const newIndex = Math.min(activeIndex + selectOffset, next.length - 1)
      setSteps(next)
      setActiveIndex(newIndex)
      setSelectedElementId(null)
      setDirty(true)
      const sel = next[newIndex]
      const v = videoRef.current
      if (v && sel?.media_kind === 'clip' && sel.clip) {
        try { v.currentTime = sel.clip.in ?? 0 } catch { /* not ready */ }
        setCurrent(0)
      }
      for (const s of replacement) {
        if (prevIds.has(s.id) || !s.clip?.src || !supabase || !user || !demo) continue
        const stepId = s.id
        extractFrameAt(s.clip.src, s.clip.in ?? 0)
          .then((frame) => uploadScreenshot(supabase!, user, demo.id, stepId, frame.blob))
          .then((url) => {
            setSteps((prev) => prev.map((p) => (p.id === stepId ? { ...p, image_url: url } : p)))
            setDirty(true)
          })
          .catch(() => { /* keep the inherited poster */ })
      }
    },
    [steps, activeIndex, pushUndo, user, demo],
  )

  // Timeline speed + delete get an undo snapshot (they're one-shot destructive
  // actions, unlike the incremental right-panel controls).
  const setClipSpeed = useCallback((sp: number) => { pushUndo(); patchClip({ speed: sp }) }, [pushUndo, patchClip])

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
        const inT = activeStep.clip.in ?? 0
        const outT = activeStep.clip.out ?? v.duration
        v.currentTime = Math.max(inT, Math.min(outT, v.currentTime + (e.key === 'ArrowRight' ? 1 : -1)))
        setCurrent(Math.max(0, v.currentTime - inT))
      } else if (key === 'm') {
        e.preventDefault()
        patchClip({ muted: !activeStep?.clip?.muted })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [preview, pageMode, isClip, activeStep, togglePlay, patchClip])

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
  const uploadMedia = useCallback(
    async (file: File) => {
      if (!supabase || !user || !demo) throw new Error('Not ready')
      return uploadElementMedia(supabase, user, demo.id, file)
    },
    [user, demo],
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

  // Timeline trash button: delete the active step, undoably.
  const deleteActiveStep = useCallback(() => {
    pushUndo()
    deleteStep(activeIndex)
  }, [pushUndo, deleteStep, activeIndex])

  const duplicateStep = useCallback((i: number) => {
    setSteps((prev) => {
      const src = prev[i]
      if (!src) return prev
      const copy: DemoStep = {
        ...src,
        id: crypto.randomUUID(),
        hotspots: src.hotspots.map((h) => ({ ...h, id: crypto.randomUUID() })),
      }
      return [...prev.slice(0, i + 1), copy, ...prev.slice(i + 1)]
    })
    setActiveIndex(i + 1)
    setCanvasView('step')
    setSelectedElementId(null)
    setDirty(true)
  }, [])

  const moveStep = useCallback((from: number, to: number) => {
    setSteps((prev) => {
      if (from === to || to < 0 || to >= prev.length) return prev
      const next = [...prev]
      const [m] = next.splice(from, 1)
      next.splice(to, 0, m)
      return next
    })
    setActiveIndex((cur) => {
      if (cur === from) return to
      if (from < cur && to >= cur) return cur - 1
      if (from > cur && to <= cur) return cur + 1
      return cur
    })
    setDirty(true)
  }, [])

  // Append + persist steps in one place (Video Mix has no section reflow).
  const persistSteps = useCallback(
    async (next: DemoStep[]) => {
      if (!supabase || !demo) return
      await replaceSteps(supabase, demo.id, next)
      setSteps(next)
    },
    [demo],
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
      })
      await replaceSteps(supabase, demo.id, steps)
      setDirty(false)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }, [demo, steps])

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

  // Capture an exact [inT, outT] range of the active source as a new clip step.
  // The poster is a frame grabbed at the range start.
  const captureRangeAsStep = useCallback(async (inT: number, outT: number) => {
    if (!supabase || !demo || !activeAsset || !user) return
    setError(null)
    setCaptureBusy(true)
    try {
      const frame = await extractFrameAt(activeAsset.url, inT)
      const firstNew = steps.length
      const newSteps = await framesToSteps(supabase, user!, demo.id, [{ ...frame, timestamp: inT, outTimestamp: outT }], {
        mode: 'video',
        videoUrl: activeAsset.url,
        videoDuration: activeAsset.duration || sourceDur || undefined,
        startPosition: firstNew,
      })
      await persistSteps([...steps, ...newSteps])
      setActiveIndex(firstNew)
      setCanvasView('step')
    } catch (e) {
      setError(errorMessage(e, 'Could not add a step from the video.'))
    } finally {
      setCaptureBusy(false)
    }
  }, [demo, activeAsset, sourceDur, steps, user, persistSteps])

  // Manual step (Add-step menu / toolbar scissors): on the source view use the
  // marked range; elsewhere cut playhead → +5s (capped at the source end).
  const addStepFromPlayhead = useCallback(async () => {
    if (!activeAsset) return
    if (captureRange && canvasView === 'source') {
      await captureRangeAsStep(captureRange.in, captureRange.out)
      return
    }
    const dur = sourceDur || activeAsset.duration || 0
    const at = sourceVideoRef.current?.currentTime ?? sourceTime
    await captureRangeAsStep(at, dur > 0 ? Math.max(Math.min(at + 5, dur), at + 0.5) : at + 5)
  }, [activeAsset, captureRange, canvasView, sourceDur, sourceTime, captureRangeAsStep])

  // Auto-detect: scene-sample the source into clip steps split at screen changes.
  const autoDetect = useCallback(async () => {
    if (!supabase || !demo || !activeAsset || !user) return
    setDetecting(true)
    setError(null)
    try {
      const frames = await autoSampleFrames(activeAsset.url)
      const firstNew = steps.length
      const newSteps = await framesToSteps(supabase, user!, demo.id, frames, {
        mode: 'video',
        videoUrl: activeAsset.url,
        videoDuration: activeAsset.duration,
        startPosition: firstNew,
      })
      await persistSteps([...steps, ...newSteps])
      setActiveIndex(firstNew)
      setCanvasView('step')
    } catch (e) {
      setError(errorMessage(e, 'Could not auto-detect steps.'))
    } finally {
      setDetecting(false)
    }
  }, [demo, activeAsset, steps, user, persistSteps])

  const totalDuration = useMemo(() => steps.reduce((sum, s) => sum + clipLen(s), 0), [steps])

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
          <DemoPlayer steps={steps} title={demo.title} intro={demo.intro} outro={demo.outro} sections={demo.sections} tour={demo.tour} initialIndex={activeIndex} />
        </div>
      </div>
    )
  }

  return (
    <div className="cs-app relative flex flex-col h-full" style={{ color: 'var(--text)', background: 'var(--panel-2)' }}>
      {/* Top bar */}
      <header className="flex items-center gap-3 px-4 shrink-0" style={{ height: 56, background: 'var(--panel)', borderBottom: '1px solid var(--border)', zIndex: 30 }}>
        <button onClick={() => router.push('/studio/demos')} className="flex items-center gap-1.5 text-sm font-bold" style={{ color: 'var(--text-muted)' }}>
          <Chevron /> {t('studio.navDemos')}
        </button>
        <Sep />
        <input
          value={demo.title}
          onChange={(e) => { setDemo({ ...demo, title: e.target.value }); setDirty(true) }}
          className="font-bold text-sm bg-transparent outline-none"
          style={{ width: 230, padding: '7px 8px', borderRadius: 8, color: 'var(--text)' }}
        />
        <TypeBadge label={t('studio.ndVideo')} />
        <SavedDot saving={saving} dirty={dirty} />
        <div className="flex-1" />
        <SoonTool label={t('studio.aiVoice')} />
        <SoonTool label={t('studio.videoAvatar')} />
        <Sep />
        <button
          onClick={() => setToolbarOpen((o) => !o)}
          title={t('studio.toolbarToggle')}
          className="btn btn-ghost btn-sm"
          style={toolbarOpen ? { background: 'var(--primary-soft)', color: 'var(--primary-ink)' } : undefined}
          aria-pressed={toolbarOpen}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>
        </button>
        <button onClick={() => setPreview(true)} className="btn btn-ghost btn-sm">{t('studio.preview')}</button>
        <button onClick={save} disabled={saving || !dirty} className="btn btn-primary btn-sm">
          {saving ? t('studio.saving') : dirty ? t('studio.save') : t('studio.saved')}
        </button>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Sources + Steps rail */}
        <aside className="shrink-0 flex flex-col" style={{ width: 274, background: 'var(--panel)', borderRight: '1px solid var(--border)' }}>
          {/* Sources section */}
          <div style={{ borderBottom: '1px solid var(--border)' }}>
            <div className="flex items-center px-4 pt-4 pb-3">
              <SecLabel>{t('studio.vmSources')}</SecLabel>
              <div className="flex-1" />
              <button onClick={() => setCaptureOpen(true)} className="text-xs font-bold" style={{ color: 'var(--primary)' }}>
                + {t('studio.vmAddSource')}
              </button>
            </div>
            <div className="px-3.5 pb-3.5 flex flex-col gap-2" style={{ maxHeight: 188, overflowY: 'auto' }}>
              {assets.length === 0 ? (
                <p className="text-xs px-1" style={{ color: 'var(--text-muted)' }}>{t('studio.vmNoSources')}</p>
              ) : (
                assets.map((a) => {
                  const sel = showSource && a.id === activeAsset?.id
                  return (
                    <button
                      key={a.id}
                      onClick={() => selectAsset(a.id)}
                      className="shrink-0 flex items-center gap-2.5 text-left rounded-xl px-2.5 py-2"
                      style={{ background: 'var(--panel)', border: `1.5px solid ${sel ? 'var(--primary)' : 'var(--border)'}`, boxShadow: sel ? 'var(--sh-sm)' : 'none' }}
                    >
                      <span className="grid place-items-center shrink-0" style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--primary-soft)', color: 'var(--primary-ink)' }}>
                        <FilmIcon />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold">{a.name || t('studio.vmSourceN', { n: 1 })}</span>
                        <span className="block font-mono" style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>{fmt(a.duration ?? 0)}</span>
                      </span>
                    </button>
                  )
                })
              )}
            </div>
          </div>

          {/* Steps section */}
          <div className="flex items-center px-4 pt-4 pb-3">
            <SecLabel>{t('studio.steps')}</SecLabel>
            <div className="flex-1" />
            <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>{fmt(totalDuration)} {t('studio.vmTotal')}</span>
          </div>
          <div className="flex-1 overflow-y-auto px-3.5 pb-3.5 flex flex-col gap-2">
            <PageRailCard
              label={t('studio.introPage')}
              sub={t('studio.introHero')}
              active={pageMode === 'intro'}
              enabled={!!demo.intro?.enabled}
              onSelect={() => selectPage('intro')}
              onToggle={() => updateIntro({ enabled: !demo.intro?.enabled })}
            />
            {steps.length === 0 && (
              <p className="text-xs px-1" style={{ color: 'var(--text-muted)' }}>{t('studio.noSteps')}</p>
            )}
            {steps.map((s, i) => {
              const still = s.media_kind === 'still'
              const sel = canvasView === 'step' && i === activeIndex
              const isDropTarget = dropIndex === i && dragIndex !== null && dragIndex !== i
              return (
                <div
                  key={s.id}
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
                    {still ? t('studio.vmStill') : fmt(clipLen(s))}
                  </span>
                  <div className="relative" style={{ aspectRatio: '16/10', background: 'var(--surface)' }}>
                    {s.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.image_url} alt={s.title || `Step ${i + 1}`} className="w-full h-full object-cover" draggable={false} />
                    ) : null}
                    <span className="absolute z-10 grid place-items-center font-mono" style={{ top: 6, left: 6, width: 18, height: 18, borderRadius: 6, fontSize: 10, fontWeight: 800, color: '#fff', background: 'var(--primary)' }}>{i + 1}</span>
                    {/* hover controls: duplicate + delete */}
                    <span className="absolute z-20 flex items-center gap-1 opacity-0 group-hover/step:opacity-100 transition-opacity" style={{ bottom: 6, right: 6 }}>
                      <RailCtrlBtn onClick={(e) => { e.stopPropagation(); duplicateStep(i) }} title={t('studio.duplicate')}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
                      </RailCtrlBtn>
                      <RailCtrlBtn onClick={(e) => { e.stopPropagation(); deleteStep(i) }} title={t('studio.delete')} danger>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
                      </RailCtrlBtn>
                    </span>
                  </div>
                  <div className="px-2 pt-1.5 pb-1.5 text-xs font-bold truncate">{s.title || t('studio.stepN', { n: i + 1 })}</div>
                </div>
              )
            })}
            <PageRailCard
              label={t('studio.outroPage')}
              sub={t('studio.outroCta')}
              active={pageMode === 'outro'}
              enabled={!!demo.outro?.enabled}
              onSelect={() => selectPage('outro')}
              onToggle={() => updateOutro({ enabled: !demo.outro?.enabled })}
            />
          </div>
          <div className="p-3.5 relative" style={{ borderTop: '1px solid var(--border)' }}>
            {addOpen && (
              <AddStepMenu
                onClose={() => setAddOpen(false)}
                sections={[
                  {
                    items: [
                      { icon: <ClipIcon />, title: t('studio.vmAddClip'), sub: t('studio.vmAddClipDesc'), onClick: () => { addStepFromPlayhead(); setAddOpen(false) }, disabled: !activeAsset },
                      { icon: <DetectIcon />, title: t('studio.vmAutoDetectMenu'), sub: t('studio.vmAutoDetectDesc'), onClick: () => { autoDetect(); setAddOpen(false) }, disabled: !activeAsset },
                    ],
                  },
                  {
                    label: t('studio.vmSourceSection'),
                    items: [
                      { icon: <LibIcon />, title: t('studio.vmFromLibrary'), sub: t('studio.vmFromLibraryDesc'), onClick: () => { setLibraryOpen(true); setAddOpen(false) } },
                      { icon: <RecordIcon />, title: t('studio.vmRecordSource'), sub: t('studio.vmRecordSourceDesc'), onClick: () => { setCaptureOpen(true); setAddOpen(false) } },
                    ],
                  },
                ]}
              />
            )}
            <button
              onClick={() => setAddOpen((o) => !o)}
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
              zoomEnabled={activeStep.zoom?.enabled ?? false}
              onToggleZoom={toggleZoom}
              canDelete={!!selectedElementId}
              onDelete={deleteSelectedEl}
              onCaptureClip={addStepFromPlayhead}
              captureClipDisabled={!activeAsset}
              mediaKind={activeStep.media_kind ?? 'still'}
              onToggleKind={() => setKind(activeStep.media_kind === 'still' ? 'clip' : 'still')}
            />
          </div>
        )}

        {/* Center: page editor, or canvas + timeline */}
        <div className="flex-1 min-w-0 flex flex-col">
          {pageMode ? (
            <PagePreview mode={pageMode} demo={demo} editable onUpdateIntro={updateIntro} onUpdateOutro={updateOutro} />
          ) : (
          <>
          <main className="flex-1 min-h-0 relative flex items-center justify-center" style={{ padding: '30px 34px', overflow: displayScale === 'fit' ? 'hidden' : 'auto' }}>
            {/* Editor-only display zoom */}
            {(showSource || activeStep) && (
              <div className="absolute z-30 flex items-center gap-1" style={{ top: 12, right: 16, background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 10, padding: 3, boxShadow: 'var(--sh-sm)' }}>
                {(['fit', '125', '150'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setDisplayScale(s)}
                    className="font-mono"
                    style={{ fontSize: 11, fontWeight: 700, padding: '4px 9px', borderRadius: 7, color: displayScale === s ? 'var(--primary-ink)' : 'var(--text-muted)', background: displayScale === s ? 'var(--primary-soft)' : 'transparent' }}
                  >
                    {s === 'fit' ? t('studio.vmFit') : `${s}%`}
                  </button>
                ))}
              </div>
            )}

            {showSource && activeAsset ? (
              // Source capture view — play the recording, mark a range, cut steps.
              <div className="w-full flex justify-center" style={{ transform: displayScale === 'fit' ? undefined : `scale(${displayScale === '125' ? 1.25 : 1.5})`, transformOrigin: 'top center' }}>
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
                  onAutoDetect={autoDetect}
                  onCapture={addStepFromPlayhead}
                  onSelectStep={selectStep}
                />
              </div>
            ) : !activeStep ? (
              <div className="text-center">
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
              <div className="relative w-full h-full" style={{ transform: displayScale === 'fit' ? undefined : `scale(${displayScale === '125' ? 1.25 : 1.5})`, transformOrigin: 'top center' }}>
                <StepCanvas
                  step={activeStep}
                  tool={tool}
                  selectedElementId={selectedElementId}
                  onSelectElement={setSelectedElementId}
                  onChange={onCanvasChange}
                  onDeleteElement={deleteElementById}
                  onEditElement={(elId) => setSelectedElementId(elId)}
                  hideElement={hideElement}
                  underlay={isClip ? (
                    <>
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
                          <span className="font-mono" style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: 'rgba(255,255,255,0.16)' }}>{activeStep.clip?.speed ?? 1}×</span>
                        </div>
                      </div>
                    </>
                  ) : undefined}
                />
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
              onSeek={seekToClipT}
              onSelectElement={setSelectedElementId}
              onPatchElement={patchElement}
              onTrimStart={pushUndo}
              onTrim={handleTrim}
              onApplyEdit={applyClipEdit}
              onDeleteStep={deleteActiveStep}
              onSetSpeed={setClipSpeed}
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
                <button onClick={autoDetect} disabled={detecting} className="btn btn-primary w-full">
                  {detecting ? t('studio.autoDetecting') : t('studio.autoDetect')}
                </button>
              </div>
              <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>{t('studio.vmCaptureRangeTitle')}</div>
                <p style={{ margin: '0 0 12px', fontSize: 12, lineHeight: 1.5, color: 'var(--text-muted)' }}>{t('studio.vmCaptureHelp')}</p>
                <button onClick={addStepFromPlayhead} disabled={captureBusy || !captureRange} className="btn btn-ghost w-full disabled:opacity-50">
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
                        <LabeledInput label={t('studio.vmIn')} value={fmt(activeStep.clip?.in ?? 0)} onChange={(v) => replaceActiveStep(trimClipIn(activeStep, parse(v)))} mono />
                        <LabeledInput label={t('studio.vmOut')} value={fmt(activeStep.clip?.out ?? 30)} onChange={(v) => replaceActiveStep(trimClipOut(activeStep, parse(v)))} mono />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
                        <span>{t('studio.vmSpeed')}</span><span className="font-mono" style={{ color: 'var(--text)' }}>{activeStep.clip?.speed ?? 1}×</span>
                      </div>
                      <div className="flex gap-1.5 flex-wrap">
                        {SPEEDS.map((sp) => {
                          const on = (activeStep.clip?.speed ?? 1) === sp
                          return (
                            <button key={sp} onClick={() => patchClip({ speed: sp })} className="font-mono" style={{ fontSize: 12, fontWeight: 700, padding: '6px 11px', borderRadius: 8, border: `1.5px solid ${on ? 'var(--primary)' : 'var(--border)'}`, background: on ? 'var(--primary-softer)' : 'transparent', color: on ? 'var(--primary-ink)' : 'var(--text-muted)' }}>{sp}×</button>
                          )
                        })}
                      </div>
                    </div>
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
                onPatchMeta={patchMeta}
                onUploadMedia={uploadMedia}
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
    </div>
  )
}

/* Add-step menu icons (Video Mix) */
const ClipIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><line x1="20" y1="4" x2="8.12" y2="15.88" /><line x1="14.47" y1="14.48" x2="20" y2="20" /><line x1="8.12" y1="8.12" x2="12" y2="12" /></svg>
const DetectIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" /><path d="M8 12h8" /></svg>
const LibIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7h18v13H3z" /><path d="M8 7V4h8v3" /></svg>
const RecordIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="14" height="16" rx="2" /><path d="m22 8-6 4 6 4z" /></svg>


// ── small presentational helpers ─────────────────────────────────────────────
// Intro / Outro rail card with an enable toggle (mirrors the Standard rail).
function PageRailCard({ label, sub, active, enabled, onSelect, onToggle }: { label: string; sub: string; active: boolean; enabled: boolean; onSelect: () => void; onToggle: () => void }) {
  return (
    <div
      className="shrink-0 flex items-center gap-2.5 rounded-xl px-2.5 py-2"
      style={{ background: 'var(--panel)', border: `1.5px solid ${active ? 'var(--primary)' : 'var(--border)'}`, boxShadow: active ? 'var(--sh-sm)' : 'none' }}
    >
      <button onClick={onSelect} className="flex items-center gap-2.5 text-left flex-1 min-w-0">
        <span className="grid place-items-center shrink-0" style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--surface)', color: 'var(--text-muted)' }}>◰</span>
        <span className="min-w-0">
          <span className="block truncate text-xs font-bold">{label}</span>
          <span className="block truncate" style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>{sub}</span>
        </span>
      </button>
      <button
        onClick={onToggle}
        aria-label={label}
        className="shrink-0 rounded-full relative"
        style={{ width: 34, height: 19, background: enabled ? 'var(--primary)' : 'var(--border)', transition: 'background .15s' }}
      >
        <span className="absolute rounded-full bg-white" style={{ top: 2, left: enabled ? 17 : 2, width: 15, height: 15, transition: 'left .15s' }} />
      </button>
    </div>
  )
}
function FilmIcon() { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" /></svg> }
// Small circular control button overlaid on step-rail thumbnails (duplicate / delete).
function RailCtrlBtn({ onClick, title, danger, children }: { onClick: (e: React.MouseEvent) => void; title: string; danger?: boolean; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="grid place-items-center rounded-md"
      style={{ width: 22, height: 22, color: danger ? '#dc2626' : 'var(--text)', background: 'rgba(255,255,255,0.92)', border: '1px solid var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.25)' }}
    >
      {children}
    </button>
  )
}
function PlayIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg> }
function PauseIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h3v14H7zM14 5h3v14h-3z" /></svg> }
function Sep() { return <span style={{ width: 1, height: 24, background: 'var(--border)' }} /> }
function Chevron() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg> }
function SecLabel({ children }: { children: ReactNode }) {
  return <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>{children}</span>
}
function FieldLabel({ children }: { children: ReactNode }) {
  return <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>{children}</div>
}
function TypeBadge({ label }: { label: string }) {
  return <span className="inline-flex items-center gap-1.5" style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.03em', textTransform: 'uppercase', padding: '3px 9px', borderRadius: 7, color: 'var(--primary-ink)', background: 'var(--primary-soft)' }}>{label}</span>
}
function SavedDot({ saving, dirty }: { saving: boolean; dirty: boolean }) {
  const { t } = useTranslation()
  return (
    <span className="inline-flex items-center gap-1.5" style={{ fontSize: 12, color: 'var(--text-dim)', fontWeight: 600 }}>
      <span style={{ width: 7, height: 7, borderRadius: 999, background: dirty ? 'var(--text-dim)' : 'var(--green)' }} />
      {saving ? t('studio.saving') : dirty ? t('studio.draft') : t('studio.saved')}
    </span>
  )
}
function SoonTool({ label }: { label: string }) {
  const { t } = useTranslation()
  return (
    <button disabled className="btn btn-ghost btn-sm opacity-60" title={t('studio.proSoon')}>
      {label}<span style={{ fontSize: 9, fontWeight: 800, textTransform: 'uppercase', marginLeft: 4, color: 'var(--text-dim)' }}>{t('studio.soon')}</span>
    </button>
  )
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
