'use client'

import { Suspense, useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { deleteDemo, getDemo, getDemoType, listDemos, replaceSteps, updateDemo } from '@/lib/studio/demo-service'
import VideoMixEditor from '@/components/studio/editor/VideoMixEditor'
import SandboxEditor from '@/components/studio/editor/SandboxEditor'
import EditorCaptureOverlay from '@/components/studio/capture/EditorCaptureOverlay'
import { uploadElementMedia, framesToSteps } from '@/lib/studio/storage'
import { createAsset } from '@/lib/studio/asset-service'
import { extractFrameAt, autoSampleFrames } from '@/lib/studio/frame-extraction'
import { detectTextRegions, regionsToHotspots } from '@/lib/studio/ocr'
import { reflowSteps } from '@/lib/studio/sections'
import { useDocHistory } from '@/lib/studio/use-doc-history'
import { useOrg } from '@/lib/org-context'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import type { Demo, DemoStep, DemoAsset, DemoListItem, SectionMeta, IntroCard, ExitCard, StepElement, DemoType, LibraryAsset } from '@/lib/studio/types'
import { defaultZoomRegion, isRegionElement } from '@/lib/studio/types'
import { resolvePlacement, rotatePlacement } from '@/lib/studio/placement'
import SectionedStepList, { type PageMode, type AddStepKind, type AddStepAt } from '@/components/studio/editor/SectionedStepList'
import SourceCapturePanel from '@/components/studio/editor/SourceCapturePanel'
import StepCanvas from '@/components/studio/editor/StepCanvas'
import ViewportZoomControl, { useViewportZoom } from '@/components/studio/editor/ViewportZoomControl'
import EditorToolbar, { type EditorTool } from '@/components/studio/editor/EditorToolbar'
import EditorTopBar, { type AddElementKind } from '@/components/studio/editor/EditorTopBar'
import AiSuggestButton from '@/components/cloud/AiSuggestButton'
import PropertiesPanel from '@/components/studio/editor/PropertiesPanel'
import DemoSettingsDialog from '@/components/studio/editor/DemoSettingsDialog'
import StepAutoplayDialog, { applyAutoplayPatch, type StepAutoplayPatch } from '@/components/studio/editor/StepAutoplayDialog'
import ShareDialog from '@/components/share/ShareDialog'
import { PagePreview, PageSettings } from '@/components/studio/editor/PageEditor'
import LibraryImagePicker from '@/components/studio/editor/LibraryImagePicker'
import LibraryMediaPicker from '@/components/studio/editor/LibraryMediaPicker'
import DemoPublishBar from '@/components/studio/editor/DemoPublishBar'
import TourPreview from '@/components/studio/editor/TourPreview'
import DemoPlayer from '@/components/studio/player/DemoPlayer'

function StandardEditor() {
  const { t } = useTranslation()
  const router = useRouter()
  const params = useSearchParams()
  const { user } = useStudioAuth()
  const { canCreate, loading: orgLoading } = useOrg()
  const id = params.get('id')

  // Editing demos is a creator/admin capability; redirect viewers away.
  useEffect(() => {
    if (!orgLoading && !canCreate) router.replace('/studio/content')
  }, [orgLoading, canCreate, router])

  const [demo, setDemo] = useState<Demo | null>(null)
  const [otherDemos, setOtherDemos] = useState<DemoListItem[]>([])
  const [steps, setSteps] = useState<DemoStep[]>([])
  const [activeIndex, setActiveIndex] = useState(0)
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null)
  const [tool, setTool] = useState<EditorTool>('select')
  const [toolbarOpen, setToolbarOpen] = useState(true)
  const [pageMode, setPageMode] = useState<PageMode>(null)
  // Source-based flow (same model as Video Mix): the demo's recordings live in
  // `demo.assets`; the source view captures frames from them as steps.
  const [assets, setAssets] = useState<DemoAsset[]>([])
  const [activeAssetId, setActiveAssetId] = useState<string | null>(null)
  const [canvasView, setCanvasView] = useState<'step' | 'source'>('step')
  const [detecting, setDetecting] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const sourceVideoRef = useRef<HTMLVideoElement | null>(null)
  const [sourceTime, setSourceTime] = useState(0)
  const [sourceDur, setSourceDur] = useState(0)
  const [guides, setGuides] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [preview, setPreview] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [ocrBusy, setOcrBusy] = useState(false)
  // Capture happens inside the editor now: "Capture Now" on the New Demo page
  // creates an empty demo and lands here with ?capture=1 to open the overlay.
  const [captureOpen, setCaptureOpen] = useState(() => params.get('capture') === '1')
  // Top-bar gear dialog + sharing modal ("saved" = a dirty doc was saved on open).
  const [settingsOpen, setSettingsOpen] = useState(false)
  // Per-step autoplay dialog (opened from a step card's "⋯" menu).
  const [autoplayIdx, setAutoplayIdx] = useState<number | null>(null)
  const [shareOpen, setShareOpen] = useState<{ savedNote: boolean } | null>(null)
  // Editor-only canvas zoom (Fit / percent, pinch via wheelRef on the canvas host).
  const { zoom, setZoom, zoomIn, zoomOut, scale, wheelRef } = useViewportZoom()

  // Global undo/redo over the whole document ({demo, steps}). All mutators
  // update demo/steps immutably, so the hook can snapshot on reference changes.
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
          setSteps(steps)
          const a = meta.assets ?? []
          setAssets(a)
          setActiveAssetId(a[0]?.id ?? null)
          // A demo with a source but no steps opens on the source view.
          setCanvasView(steps.length === 0 && a.length > 0 ? 'source' : 'step')
        }
      })
      .finally(() => setLoading(false))
  }, [id])

  // Other demos, for the exit-card "link a demo" picker.
  useEffect(() => {
    if (!supabase || !user) return
    listDemos(supabase, user).then(setOtherDemos).catch(() => setOtherDemos([]))
  }, [user])

  const activeStep = steps[activeIndex]
  const activeAsset = assets.find((a) => a.id === activeAssetId) ?? assets[0] ?? null
  const showSource = !pageMode && canvasView === 'source' && !!activeAsset

  const selectStep = useCallback((i: number) => {
    setActiveIndex(i)
    setSelectedElementId(null)
    setPageMode(null)
    setCanvasView('step')
  }, [])

  const selectAsset = useCallback((aid: string) => {
    setActiveAssetId(aid)
    setCanvasView('source')
    setPageMode(null)
    setSelectedElementId(null)
  }, [])

  const updateStep = useCallback(
    (next: DemoStep) => {
      setSteps((prev) => prev.map((s, i) => (i === activeIndex ? next : s)))
      setDirty(true)
    },
    [activeIndex],
  )

  const reorder = useCallback((index: number, delta: number) => {
    const j = index + delta
    setSteps((prev) => {
      if (j < 0 || j >= prev.length) return prev
      const next = [...prev]
      ;[next[index], next[j]] = [next[j], next[index]]
      return next
    })
    setActiveIndex((cur) => (cur === index ? index + delta : cur))
    setDirty(true)
  }, [])

  const deleteStep = useCallback((index: number) => {
    setSteps((prev) => prev.filter((_, i) => i !== index))
    setActiveIndex((cur) => Math.max(0, cur >= index ? cur - 1 : cur))
    setDirty(true)
  }, [])

  // Clone a step (new step + hotspot ids) right after the original, select the copy.
  const duplicateStep = useCallback((index: number) => {
    setSteps((prev) => {
      const src = prev[index]
      if (!src) return prev
      const copy: DemoStep = {
        ...src,
        id: crypto.randomUUID(),
        hotspots: src.hotspots.map((h) => ({ ...h, id: crypto.randomUUID() })),
      }
      return [...prev.slice(0, index + 1), copy, ...prev.slice(index + 1)]
    })
    setActiveIndex(index + 1)
    setSelectedElementId(null)
    setPageMode(null)
    setDirty(true)
  }, [])

  // Per-step autoplay override from the "⋯" menu dialog (one undo entry).
  const applyStepAutoplay = useCallback((index: number, patch: StepAutoplayPatch, applyAll: boolean) => {
    setSteps((prev) => prev.map((s, i) => (applyAll || i === index ? applyAutoplayPatch(s, patch) : s)))
    setDirty(true)
  }, [])

  // Reassign a step to a section, then reflow so array order matches grouping.
  const assignStep = useCallback(
    (index: number, sectionId: string | undefined) => {
      if (!demo) return
      const activeId = steps[activeIndex]?.id
      const updated = steps.map((s, i) => (i === index ? { ...s, section_id: sectionId } : s))
      const reflowed = reflowSteps(updated, demo.sections)
      setSteps(reflowed)
      const newActive = reflowed.findIndex((s) => s.id === activeId)
      if (newActive >= 0) setActiveIndex(newActive)
      setDirty(true)
    },
    [demo, steps, activeIndex],
  )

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


  // Inline edits from the on-canvas welcome/exit previews + the Page settings panel.
  const updateIntro = useCallback((patch: Partial<IntroCard>) => {
    setDemo((prev) => (prev ? { ...prev, intro: { enabled: prev.intro?.enabled ?? false, ...prev.intro, ...patch } } : prev))
    setDirty(true)
  }, [])

  const updateOutro = useCallback((patch: Partial<ExitCard>) => {
    setDemo((prev) => (prev ? { ...prev, outro: { enabled: prev.outro?.enabled ?? false, ...prev.outro, ...patch } } : prev))
    setDirty(true)
  }, [])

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

  const toggleZoom = useCallback(() => {
    if (!activeStep) return
    const prev = activeStep.zoom ?? { enabled: false }
    const enabled = !(prev.enabled ?? false)
    // Seed a default zoom-area on first enable; keep the region on disable so
    // re-enabling restores the author's box.
    const region = enabled && !prev.region ? defaultZoomRegion() : prev.region
    updateStep({ ...activeStep, zoom: { ...prev, enabled, region } })
  }, [activeStep, updateStep])

  const deleteSelected = useCallback(() => {
    if (!activeStep || !selectedElementId) return
    updateStep({ ...activeStep, hotspots: activeStep.hotspots.filter((h) => h.id !== selectedElementId) })
    setSelectedElementId(null)
  }, [activeStep, selectedElementId, updateStep])

  // ⇧R: rotate the selected element's card to the next side clockwise (same
  // action as the rotate icon on the card and the inspector position picker).
  const rotateSelectedCard = useCallback(() => {
    if (!activeStep || !selectedElementId) return
    const el = activeStep.hotspots.find((h) => h.id === selectedElementId)
    if (!el || !isRegionElement(el)) return
    const { side } = resolvePlacement(el.card?.placement, el.x + el.w / 2, el.y + el.h / 2)
    const card = { ...(el.card ?? {}), placement: rotatePlacement(el.card?.placement, side), x: undefined, y: undefined }
    updateStep({ ...activeStep, hotspots: activeStep.hotspots.map((h) => (h.id === el.id ? { ...h, card } : h)) })
  }, [activeStep, selectedElementId, updateStep])

  // Delete/Backspace: selected element first, else the active step. ⇧R rotates
  // the selected element's card. Both skipped while typing, previewing, on an
  // intro/outro page, or with a dialog open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const rotate = e.shiftKey && e.key.toLowerCase() === 'r'
      if (e.key !== 'Delete' && e.key !== 'Backspace' && !rotate) return
      if (preview || pageMode || showSource || settingsOpen || shareOpen || libraryOpen || captureOpen || autoplayIdx != null) return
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
        deleteSelected()
      } else if (activeStep) {
        e.preventDefault()
        deleteStep(activeIndex)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [preview, pageMode, showSource, settingsOpen, shareOpen, libraryOpen, captureOpen, autoplayIdx, selectedElementId, activeStep, activeIndex, deleteSelected, deleteStep, rotateSelectedCard])

  // Clone Mode: OCR the screenshot and pre-place hotspots over detected text
  // (likely buttons/links) so the author wires navigation instead of drawing
  // every region by hand. Imperfect — results stay editable on the canvas.
  const autoDetectText = useCallback(async () => {
    if (!activeStep || ocrBusy) return
    setOcrBusy(true)
    try {
      const regions = await detectTextRegions(activeStep.image_url)
      const hotspots = regionsToHotspots(regions)
      if (hotspots.length > 0) {
        updateStep({ ...activeStep, hotspots: [...activeStep.hotspots, ...hotspots] })
      }
    } catch {
      // OCR is best-effort; a failure leaves the step untouched.
    } finally {
      setOcrBusy(false)
    }
  }, [activeStep, ocrBusy, updateStep])

  // Drop a centered modal element (media / text) onto the active step.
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
      }
      updateStep({ ...activeStep, hotspots: [...activeStep.hotspots, el] })
      setSelectedElementId(el.id)
    },
    [activeStep, updateStep, t],
  )

  // Unified tool/element picker shared by the floating toolbar and the top-bar
  // Add-element menu. Region tools (hotspot/tooltip) arm a draw mode; modal
  // tools (text/media) insert immediately.
  const pickTool = useCallback(
    (tl: EditorTool) => {
      setPageMode(null)
      if (tl === 'text') { insertModal('textModal'); setTool('select'); return }
      if (tl === 'media') { insertModal('mediaModal'); setTool('select'); return }
      setSelectedElementId(null)
      setTool(tl)
    },
    [insertModal],
  )

  const addElement = useCallback((kind: AddElementKind) => pickTool(kind), [pickTool])

  const editElement = useCallback((id: string) => { setPageMode(null); setSelectedElementId(id) }, [])

  const deleteElementById = useCallback(
    (id: string) => {
      if (!activeStep) return
      updateStep({ ...activeStep, hotspots: activeStep.hotspots.filter((h) => h.id !== id) })
      setSelectedElementId((cur) => (cur === id ? null : cur))
    },
    [activeStep, updateStep],
  )

  const uploadMedia = useCallback(
    async (file: File) => {
      if (!supabase || !user || !demo) throw new Error('Not ready')
      return uploadElementMedia(supabase, user, demo.id, file)
    },
    [user, demo],
  )

  // Element-media uploads land in the user's Library (visible under My assets)
  // and the element references the asset's URL. Intro/outro hero/logo uploads
  // stay demo-scoped via `uploadMedia` above.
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
      if (!activeStep || !mediaPickFor) return
      updateStep({
        ...activeStep,
        hotspots: activeStep.hotspots.map((h) =>
          h.id === mediaPickFor
            ? { ...h, media: { ...(h.media ?? {}), url: asset.url, kind: asset.kind === 'video' ? ('video' as const) : ('image' as const) } }
            : h,
        ),
      })
      setMediaPickFor(null)
    },
    [activeStep, mediaPickFor, updateStep],
  )

  const selectPage = useCallback((mode: 'intro' | 'outro') => {
    setPageMode(mode)
    setSelectedElementId(null)
  }, [])

  // Where the next added step should land ("insert here" zone); null = append.
  // Stored on a ref because the capture overlay / library picker resolve async.
  const pendingInsertRef = useRef<AddStepAt | null>(null)

  const addStep = useCallback(
    (kind: AddStepKind, at?: AddStepAt) => {
      if (kind === 'page') {
        selectPage('intro')
        return
      }
      pendingInsertRef.current = at ?? null
      // Upload / Import open the in-editor capture overlay to add more steps.
      if (kind === 'upload' || kind === 'import') {
        setCaptureOpen(true)
        return
      }
      // Library: reuse a still image previously saved to the user's Library.
      if (kind === 'library') {
        setLibraryOpen(true)
      }
    },
    [selectPage],
  )

  // Add a Library image as a new still-image step at the pending insert point
  // (default: append). The URL is already hosted, so just mark dirty; the
  // existing save() persists via replaceSteps.
  const addStepFromLibrary = useCallback(
    (asset: LibraryAsset) => {
      if (!demo) return
      const at = pendingInsertRef.current
      pendingInsertRef.current = null
      const idx = Math.min(at?.index ?? steps.length, steps.length)
      const step: DemoStep = {
        id: crypto.randomUUID(),
        position: idx,
        image_url: asset.url,
        image_width: asset.width ?? undefined,
        image_height: asset.height ?? undefined,
        hotspots: [],
        section_id: at?.sectionId,
      }
      const reflowed = reflowSteps([...steps.slice(0, idx), step, ...steps.slice(idx)], demo.sections)
      setSteps(reflowed)
      const newIdx = reflowed.findIndex((s) => s.id === step.id)
      setActiveIndex(newIdx >= 0 ? newIdx : idx)
      setSelectedElementId(null)
      setPageMode(null)
      setDirty(true)
      setLibraryOpen(false)
    },
    [demo, steps],
  )

  // Clear the ?capture=1 flag so a reload doesn't reopen the overlay over a
  // demo that now has steps.
  const clearCaptureFlag = useCallback(() => {
    if (id && params.get('capture')) router.replace(`/studio/edit?id=${id}`)
  }, [id, params, router])

  // Captured frames arrive as ready-to-store steps; splice them in at the
  // pending insert point (default: append), persist through the same
  // reflow/replaceSteps path as a save, and close the overlay.
  const onCaptured = useCallback(
    async (newSteps: DemoStep[]) => {
      if (!supabase || !demo) return
      const at = pendingInsertRef.current
      pendingInsertRef.current = null
      const idx = Math.min(at?.index ?? steps.length, steps.length)
      const stamped = at?.sectionId ? newSteps.map((s) => ({ ...s, section_id: at.sectionId })) : newSteps
      const combined = [...steps.slice(0, idx), ...stamped, ...steps.slice(idx)]
      const ordered = reflowSteps(combined, demo.sections)
      await replaceSteps(supabase, demo.id, ordered)
      skipNext() // persisted captures aren't undoable
      setSteps(ordered)
      const firstNew = stamped[0] ? ordered.findIndex((s) => s.id === stamped[0].id) : idx
      setActiveIndex(firstNew >= 0 ? firstNew : idx)
      setCaptureOpen(false)
      clearCaptureFlag()
    },
    [demo, steps, clearCaptureFlag, skipNext],
  )

  // A recorded/uploaded video becomes a persistent demo source (same flow as
  // Video Mix); frames are captured from it in the editor's source view.
  const onAssetCaptured = useCallback(
    async (asset: DemoAsset) => {
      if (!supabase || !demo) return
      const named = { ...asset, name: asset.name ?? t('studio.vmSourceN', { n: assets.length + 1 }) }
      const next = [...assets, named]
      setAssets(next)
      setActiveAssetId(named.id)
      setCanvasView('source')
      setPageMode(null)
      await updateDemo(supabase, demo.id, { assets: next })
      setCaptureOpen(false)
      clearCaptureFlag()
    },
    [assets, demo, t, clearCaptureFlag],
  )

  // Source view: grab the frame under the playhead as a new still step.
  const captureFrameAsStep = useCallback(async () => {
    if (!supabase || !user || !demo || !activeAsset || capturing) return
    setCapturing(true)
    try {
      const frame = await extractFrameAt(activeAsset.url, sourceVideoRef.current?.currentTime ?? 0)
      const newSteps = await framesToSteps(supabase, user, demo.id, [frame], { mode: 'standard', startPosition: steps.length })
      await onCaptured(newSteps)
    } catch {
      // capture is best-effort; the editor stays untouched on failure
    } finally {
      setCapturing(false)
    }
  }, [user, demo, activeAsset, capturing, steps.length, onCaptured])

  // Source view: scene-detect distinct screens across the source → steps.
  const autoDetectSteps = useCallback(async () => {
    if (!supabase || !user || !demo || !activeAsset || detecting) return
    setDetecting(true)
    try {
      const frames = await autoSampleFrames(activeAsset.url)
      if (frames.length > 0) {
        const newSteps = await framesToSteps(supabase, user, demo.id, frames, { mode: 'standard', startPosition: steps.length })
        await onCaptured(newSteps)
      }
    } catch {
      // detection is best-effort
    } finally {
      setDetecting(false)
    }
  }, [user, demo, activeAsset, detecting, steps.length, onCaptured])

  // Back from the capture overlay: a still-empty demo is an abandoned draft, so
  // delete it and return to the New Demo page; otherwise just close the overlay.
  const onAbandonCapture = useCallback(async () => {
    pendingInsertRef.current = null
    if (steps.length === 0 && assets.length === 0 && supabase && demo) {
      await deleteDemo(supabase, demo.id)
      router.push('/studio/record')
      return
    }
    setCaptureOpen(false)
    clearCaptureFlag()
  }, [steps.length, assets.length, demo, router, clearCaptureFlag])

  const save = useCallback(async () => {
    if (!supabase || !demo) return
    setSaving(true)
    try {
      const ordered = reflowSteps(steps, demo.sections)
      await updateDemo(supabase, demo.id, {
        title: demo.title,
        description: demo.description ?? null,
        status: demo.status,
        sections: demo.sections,
        intro: demo.intro ?? null,
        outro: demo.outro ?? null,
        tour: demo.tour ?? null,
        tags: demo.tags ?? [],
        autoplay: demo.autoplay ?? true,
        style: demo.style ?? null,
      })
      await replaceSteps(supabase, demo.id, ordered)
      skipNext() // the save reflow isn't a user edit
      setSteps(ordered)
      setDirty(false)
    } finally {
      setSaving(false)
    }
  }, [demo, steps, skipNext])

  // Top-bar Share: persist any pending edits first (the recipient should see
  // what the author sees), then open the sharing modal.
  const openShare = useCallback(async () => {
    const didSave = dirty
    if (dirty) await save()
    setShareOpen({ savedNote: didSave })
  }, [dirty, save])

  if (loading) {
    return <div className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</div>
  }
  if (!demo) {
    return (
      <div className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>
        {t('studio.demoNotFound')}{' '}
        <button onClick={() => router.push('/studio/demos')} style={{ color: '#FA7A05' }}>
          {t('studio.backToDemos')}
        </button>
      </div>
    )
  }

  if (preview) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: '1px solid var(--border)' }}>
          <span className="font-semibold" style={{ color: 'var(--text)' }}>{demo.title}</span>
          <button
            onClick={() => setPreview(false)}
            className="px-3 py-1.5 rounded-md text-sm font-medium"
            style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
          >
            {t('studio.exitPreview')}
          </button>
        </div>
        <div className="flex-1 min-h-0">
          <DemoPlayer steps={steps} title={demo.title} intro={demo.intro} outro={demo.outro} sections={demo.sections} tour={demo.tour} freeRoam={demo.demo_type === 'replica'} autoplay={demo.autoplay ?? true} initialIndex={activeIndex} demoStyle={demo.style} />
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex flex-col h-full" style={{ color: 'var(--text)' }}>
      <EditorTopBar
        title={demo.title}
        onTitleChange={(v) => patchMeta({ title: v })}
        badgeLabel={t('studio.ndStandard')}
        tool={tool}
        onBack={() => router.push('/studio/demos')}
        onOpenSettings={() => setSettingsOpen(true)}
        onAddElement={addElement}
        zoomEnabled={!!activeStep?.zoom?.enabled}
        zoomAvailable={!pageMode && !!activeStep}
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
        {/* Steps + sections rail */}
        <div className="w-72 shrink-0 h-full">
          <SectionedStepList
            steps={steps}
            sections={demo.sections}
            activeIndex={activeIndex}
            pageMode={pageMode}
            introEnabled={!!demo.intro?.enabled}
            outroEnabled={!!demo.outro?.enabled}
            onSelect={selectStep}
            onSelectPage={selectPage}
            onToggleIntro={() => updateIntro({ enabled: !demo.intro?.enabled })}
            onToggleOutro={() => updateOutro({ enabled: !demo.outro?.enabled })}
            onReorder={reorder}
            onDuplicate={duplicateStep}
            onAutoplay={setAutoplayIdx}
            onDelete={deleteStep}
            onAddSection={addSection}
            onRenameSection={renameSection}
            onDeleteSection={deleteSection}
            onAssignStep={assignStep}
            onAddStep={addStep}
            assets={assets}
            activeAssetId={activeAsset?.id ?? null}
            sourceViewActive={showSource}
            onSelectAsset={selectAsset}
            onAddSource={() => setCaptureOpen(true)}
          />
        </div>

        {/* Tool column — its own space so the palette never covers the canvas. */}
        {!pageMode && !showSource && activeStep && toolbarOpen && (
          <div className="shrink-0 flex flex-col items-center justify-center" style={{ width: 56, borderRight: '1px solid var(--border)', background: 'var(--panel)' }}>
            <EditorToolbar
              tool={tool}
              onTool={pickTool}
              zoomEnabled={activeStep.zoom?.enabled ?? false}
              onToggleZoom={toggleZoom}
              canDelete={!!selectedElementId}
              onDelete={deleteSelected}
            />
          </div>
        )}

        {/* Center: page editor or annotation canvas */}
        <div ref={wheelRef} className="flex-1 min-w-0 h-full relative" style={{ overflow: scale === null ? undefined : 'auto' }}>
          {pageMode ? (
            <PagePreview mode={pageMode} demo={demo} editable onUpdateIntro={updateIntro} onUpdateOutro={updateOutro} user={user} onUploadMedia={uploadMedia} />
          ) : showSource && activeAsset ? (
            /* Source view: scrub the recording, capture frames as steps. */
            <div className="h-full w-full flex items-center justify-center p-6 overflow-auto" style={{ background: 'var(--bg)' }}>
              <SourceCapturePanel
                mode="frames"
                asset={activeAsset}
                steps={steps}
                detecting={detecting}
                capturing={capturing}
                videoRef={sourceVideoRef}
                sourceTime={sourceTime}
                sourceDur={sourceDur}
                range={null}
                onRangeChange={() => {}}
                onTimeUpdate={setSourceTime}
                onLoadedMetadata={setSourceDur}
                onAutoDetect={autoDetectSteps}
                onCapture={captureFrameAsStep}
                onSelectStep={selectStep}
              />
            </div>
          ) : activeStep ? (
            <>
              {/* Only the canvas scales; the zoom pill, guides and OCR button
                  overlay the viewport (matching the Video Mix editor). */}
              <div style={{ height: '100%', transform: scale === null ? undefined : `scale(${scale})`, transformOrigin: 'top center' }}>
                <StepCanvas
                  step={activeStep}
                  tool={tool}
                  selectedElementId={selectedElementId}
                  onSelectElement={setSelectedElementId}
                  onChange={updateStep}
                  onDeleteElement={deleteElementById}
                  onEditElement={editElement}
                  demoStyle={demo.style}
                  stepIndex={activeIndex}
                  stepTotal={steps.length}
                  sections={demo.sections}
                  stepIsClip={activeStep?.media_kind === 'clip' && !!activeStep?.clip?.src}
                  onUploadMedia={uploadMediaToLibrary}
                  onRequestModalMedia={setMediaPickFor}
                  cardOverlay={
                    <>
                      {demo.tour?.enabled && demo.sections.length > 0 && (
                        <TourPreview
                          steps={steps}
                          sections={demo.sections}
                          title={demo.title}
                          activeIndex={activeIndex}
                          onJump={selectStep}
                          accent={demo.style?.color ?? undefined}
                        />
                      )}
                    </>
                  }
                />
              </div>
              <div className="absolute z-30" style={{ top: 12, left: 16 }}>
                <AiSuggestButton demoId={demo.id} steps={steps} activeIndex={activeIndex} onApply={(next) => { setSteps(next); setDirty(true) }} />
              </div>
              <div className="absolute z-30" style={{ top: 12, right: 16 }}>
                <ViewportZoomControl zoom={zoom} onZoom={setZoom} onZoomIn={zoomIn} onZoomOut={zoomOut} />
              </div>
              {guides && (
                <div className="absolute inset-0 pointer-events-none z-20" aria-hidden>
                  <div className="absolute top-0 bottom-0 left-1/2 w-px" style={{ background: 'var(--primary-border)' }} />
                  <div className="absolute left-0 right-0 top-1/2 h-px" style={{ background: 'var(--primary-border)' }} />
                  <div className="absolute top-0 bottom-0 left-1/3 w-px" style={{ background: 'var(--border)' }} />
                  <div className="absolute top-0 bottom-0 left-2/3 w-px" style={{ background: 'var(--border)' }} />
                  <div className="absolute left-0 right-0 top-1/3 h-px" style={{ background: 'var(--border)' }} />
                  <div className="absolute left-0 right-0 top-2/3 h-px" style={{ background: 'var(--border)' }} />
                </div>
              )}
              {demo.demo_type === 'replica' && (
                <button
                  onClick={autoDetectText}
                  disabled={ocrBusy}
                  className="absolute right-3 top-14 z-30 flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold disabled:opacity-60"
                  style={{ background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}
                  title={t('studio.autoDetectHint')}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7V5a1 1 0 0 1 1-1h2M4 17v2a1 1 0 0 0 1 1h2M20 7V5a1 1 0 0 0-1-1h-2M20 17v2a1 1 0 0 1-1 1h-2M8 12h8M8 9h5M8 15h6" /></svg>
                  {ocrBusy ? t('studio.autoDetecting') : t('studio.autoDetectText')}
                </button>
              )}
            </>
          ) : (
            <div className="flex items-center justify-center h-full text-sm" style={{ color: 'var(--text-muted)' }}>
              {t('studio.noSteps')}
            </div>
          )}
        </div>

        {/* Right: properties or page settings + save/share footer */}
        <div className="w-80 shrink-0 h-full flex flex-col" style={{ borderLeft: '1px solid var(--border)', background: 'var(--panel)' }}>
          <div className="flex-1 min-h-0 overflow-y-auto">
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
            ) : showSource ? null : (
              <PropertiesPanel
                demo={demo}
                step={activeStep}
                steps={steps}
                selectedElementId={selectedElementId}
                onChangeStep={updateStep}
                onSelectElement={setSelectedElementId}
                onUploadMedia={uploadMediaToLibrary}
                onPickFromLibrary={selectedElementId ? () => setMediaPickFor(selectedElementId) : undefined}
              />
            )}
          </div>
          <div className="p-4" style={{ borderTop: '1px solid var(--border)' }}>
            <DemoPublishBar demo={demo} saving={saving} dirty={dirty} onChange={patchMeta} />
          </div>
        </div>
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
        <LibraryImagePicker user={user} onPick={addStepFromLibrary} onClose={() => { pendingInsertRef.current = null; setLibraryOpen(false) }} />
      )}

      {mediaPickFor && user && (
        <LibraryMediaPicker user={user} onPick={applyPickedMedia} onClose={() => setMediaPickFor(null)} />
      )}

      <DemoSettingsDialog demo={demo} open={settingsOpen} onClose={() => setSettingsOpen(false)} onPatchMeta={patchMeta} onApplyStyleToAll={applyStyleToAllElements} />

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

// Route to the editor surface that matches the demo's capture type. Standard and
// Clone Mode (internal `replica`) share the screenshot editor — Clone differs only
// by hotspot navigation targets + a free-roam preview; Video Mix renders its own
// clip-and-timeline surface.
function EditorDispatcher() {
  const { t } = useTranslation()
  const params = useSearchParams()
  const id = params.get('id')
  const [type, setType] = useState<DemoType | null | undefined>(undefined)

  useEffect(() => {
    if (!supabase || !id) {
      setType(null)
      return
    }
    getDemoType(supabase, id).then(setType)
  }, [id])

  if (type === undefined) {
    return <div className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</div>
  }
  if (type === 'video') return <VideoMixEditor />
  if (type === 'sandbox') return <SandboxEditor />
  return <StandardEditor />
}

export default function EditDemoPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>Loading…</div>}>
      <EditorDispatcher />
    </Suspense>
  )
}
