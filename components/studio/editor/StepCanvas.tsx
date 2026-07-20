'use client'

import { useRef, useState, useCallback, useEffect } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ArrowDir, DemoStep, DemoStyle, StepElement, ElementCard, ElementMedia, ElementModal, SectionMeta, ZoomRegion } from '@/lib/studio/types'
import { elementKind, isRegionElement, defaultZoomRegion, zoomScaleFromRegion } from '@/lib/studio/types'
import type { EditorTool } from './EditorToolbar'
import { dotAnchor, isPointRegion, manualDotPlacement, resolvePlacement } from '@/lib/studio/placement'
import { ArrowGraphic, BackdropCutout, BigDot, ElementCardView, ModalView, SpotlightBrackets, rgba } from '@/components/studio/player/ElementOverlay'

type Rect = { x: number; y: number; w: number; h: number }
type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
type Corner = 'nw' | 'ne' | 'sw' | 'se'

type Interaction =
  | { mode: 'drawing'; start: { x: number; y: number }; end?: { x: number; y: number } }
  | { mode: 'moving'; id: string; grab: { dx: number; dy: number }; orig: Rect; moved: boolean; sx: number; sy: number }
  | { mode: 'resizing'; id: string; handle: Handle; orig: Rect }
  | { mode: 'zoomMoving'; grab: { dx: number; dy: number }; orig: Rect }
  | { mode: 'zoomResizing'; handle: Corner; orig: Rect }

const MIN = 0.02
const SEL = '#8b5cf6' // violet selection chrome
const ZOOM = '#0ea5e9' // sky blue zoom-area chrome (distinct from element selection)
const ZOOM_MIN_W = 1 / 3 // ≈ 3× magnification
const ZOOM_MAX_W = 0.91 // ≈ 1.1× magnification
const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)

// Resize a zoom region from a corner handle, keeping it square (w == h, so it
// matches the player's uniform-scale window) with the opposite corner anchored
// and the box kept within the frame.
function resizeZoomRegion(handle: Corner, o: Rect, p: { x: number; y: number }): Rect {
  const R = o.x + o.w
  const B = o.y + o.h
  let s = o.w
  let maxS = 1
  if (handle === 'se') { s = Math.max(p.x - o.x, p.y - o.y); maxS = Math.min(1 - o.x, 1 - o.y) }
  else if (handle === 'nw') { s = Math.max(R - p.x, B - p.y); maxS = Math.min(R, B) }
  else if (handle === 'ne') { s = Math.max(p.x - o.x, B - p.y); maxS = Math.min(1 - o.x, B) }
  else if (handle === 'sw') { s = Math.max(R - p.x, p.y - o.y); maxS = Math.min(R, 1 - o.y) }
  s = clamp(s, ZOOM_MIN_W, Math.min(ZOOM_MAX_W, maxS))
  if (handle === 'se') return { x: o.x, y: o.y, w: s, h: s }
  if (handle === 'nw') return { x: R - s, y: B - s, w: s, h: s }
  if (handle === 'ne') return { x: o.x, y: B - s, w: s, h: s }
  return { x: R - s, y: o.y, w: s, h: s } // sw
}

// Renders a step's screenshot and lets the user draw, select, move and resize
// on-screen elements. Geometry is stored normalized (0..1). Region elements
// (hotspot / tooltip) anchor to the canvas; modal elements render centered.
export default function StepCanvas({
  step,
  tool,
  selectedElementId,
  onSelectElement,
  onChange,
  onDeleteElement,
  onEditElement,
  cardOverlay,
  underlay,
  hideElement,
  zoomOverride,
  playbackZoomActive,
  demoStyle,
  stepIndex,
  stepTotal,
  sections,
  stepIsClip,
  onUploadMedia,
  onRequestModalMedia,
}: {
  step: DemoStep
  tool: EditorTool
  selectedElementId: string | null
  onSelectElement: (id: string | null) => void
  onChange: (step: DemoStep) => void
  onDeleteElement: (id: string) => void
  onEditElement: (id: string) => void
  /** Demo-level card previews (welcome / exit / tour) drawn over the screenshot. */
  cardOverlay?: ReactNode
  /** Video Mix: hide elements outside the current playhead window while a clip
   *  plays. The selected element is always kept visible so it stays editable. */
  hideElement?: (el: StepElement) => boolean
  /** Media layered over the still poster, sized to it (e.g. a Video Mix clip's
   *  <video>). The poster `image_url` still sizes the canvas so element geometry
   *  stays correct; the underlay fills the same box behind the overlays. */
  underlay?: ReactNode
  /** Video Mix: when provided, the zoom box edits this region (a timeline
   *  segment's zoom) instead of `step.zoom`. `region: null` means the target
   *  exists but has no zoom yet (box hidden); removing routes `onChange(null)`. */
  zoomOverride?: { region: ZoomRegion | null; onChange: (r: ZoomRegion | null) => void }
  /** Video Mix playback preview: true while the clip is playing with a zoom
   *  transform applied to its underlay (the editor supplies the transform on the
   *  video itself). Hides the zoom authoring chrome, which would misalign over
   *  the transformed video. */
  playbackZoomActive?: boolean
  /** Demo-wide default element style; elements without their own color/beacon
   *  style inherit it (see Demo settings → Style). */
  demoStyle?: DemoStyle | null
  /** Current step (0-based) / step count — previews the card's "n/total". */
  stepIndex?: number
  stepTotal?: number
  /** Demo sections, for the CTA popover's Chapter picker. */
  sections?: SectionMeta[]
  /** The hosted step is a playing clip — offers "Continue video" CTAs. */
  stepIsClip?: boolean
  /** Upload a media file, resolve to its (Library) URL. */
  onUploadMedia?: (file: File) => Promise<string>
  /** Open the host's Library media picker for this modal element. */
  onRequestModalMedia?: (elementId: string) => void
}) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  // Measured canvas height (content box — excludes the p-4 padding). Sizing the
  // frame from its real container makes it fit whatever hosts it (Video Mix vs
  // Standard editor), where viewport math cannot. Mirrors DemoPlayer's stage.
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null)
  const [stageH, setStageH] = useState<number | null>(null)
  // Arrow drafts also carry the live drag direction (start = tail, cursor = head).
  const [draft, setDraft] = useState<(Rect & { dir?: ArrowDir }) | null>(null)
  const [live, setLive] = useState<{ id: string; rect: Rect } | null>(null)
  const [zoomLive, setZoomLive] = useState<Rect | null>(null)
  const interaction = useRef<Interaction | null>(null)
  const drawMode = tool === 'hotspot' || tool === 'tooltip' || tool === 'arrow'
  const zoomOn = !playbackZoomActive && (zoomOverride ? zoomOverride.region != null : (step.zoom?.enabled ?? false))
  const zoomRegion = (zoomOverride ? zoomOverride.region : step.zoom?.region) ?? undefined

  const toNorm = useCallback((e: React.MouseEvent) => {
    const rect = ref.current!.getBoundingClientRect()
    return {
      x: clamp((e.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((e.clientY - rect.top) / rect.height, 0, 1),
    }
  }, [])

  const rectOf = useCallback(
    (el: StepElement): Rect =>
      live && live.id === el.id ? live.rect : { x: el.x, y: el.y, w: el.w, h: el.h },
    [live],
  )

  const onMouseDown = useCallback(
    (e: React.MouseEvent) => {
      const target = e.target as HTMLElement
      const p = toNorm(e)

      // Resize handle
      const handle = target.dataset.handle as Handle | undefined
      if (handle && selectedElementId) {
        const el = step.hotspots.find((h) => h.id === selectedElementId)
        if (el) {
          e.stopPropagation()
          interaction.current = { mode: 'resizing', id: el.id, handle, orig: { x: el.x, y: el.y, w: el.w, h: el.h } }
          return
        }
      }

      // Element body → select + start move
      const elId = target.dataset.element
      if (elId) {
        e.stopPropagation()
        const el = step.hotspots.find((h) => h.id === elId)
        if (el) {
          onSelectElement(el.id)
          if (isRegionElement(el)) {
            interaction.current = {
              mode: 'moving',
              id: el.id,
              grab: { dx: p.x - el.x, dy: p.y - el.y },
              orig: { x: el.x, y: el.y, w: el.w, h: el.h },
              moved: false,
              sx: e.clientX,
              sy: e.clientY,
            }
          }
        }
        return
      }

      // Zoom-area handle / body (only when zoom is on and not drawing elements)
      if (zoomOn && !drawMode) {
        const region = zoomRegion ?? defaultZoomRegion()
        const zHandle = target.dataset.zoomHandle as Corner | undefined
        if (zHandle) {
          e.stopPropagation()
          interaction.current = { mode: 'zoomResizing', handle: zHandle, orig: region }
          return
        }
        if (target.dataset.zoomBody != null) {
          e.stopPropagation()
          interaction.current = { mode: 'zoomMoving', grab: { dx: p.x - region.x, dy: p.y - region.y }, orig: region }
          return
        }
      }

      // Empty canvas
      if (drawMode) {
        interaction.current = { mode: 'drawing', start: p }
        setDraft({ x: p.x, y: p.y, w: 0, h: 0 })
        onSelectElement(null)
      } else {
        onSelectElement(null)
      }
    },
    [toNorm, drawMode, zoomOn, zoomRegion, step.hotspots, selectedElementId, onSelectElement],
  )

  const onMouseMove = useCallback(
    (e: React.MouseEvent) => {
      const it = interaction.current
      if (!it) return
      const p = toNorm(e)

      if (it.mode === 'drawing') {
        // Keep the raw end point: the bbox normalization below discards which
        // corner the drag started from, but arrows need tail→head direction.
        it.end = p
        setDraft({
          x: Math.min(it.start.x, p.x),
          y: Math.min(it.start.y, p.y),
          w: Math.abs(p.x - it.start.x),
          h: Math.abs(p.y - it.start.y),
          dir: `${p.y >= it.start.y ? 's' : 'n'}${p.x >= it.start.x ? 'e' : 'w'}` as ArrowDir,
        })
      } else if (it.mode === 'moving') {
        if (!it.moved && Math.hypot(e.clientX - it.sx, e.clientY - it.sy) > 3) it.moved = true
        if (it.moved) {
          const x = clamp(p.x - it.grab.dx, 0, 1 - it.orig.w)
          const y = clamp(p.y - it.grab.dy, 0, 1 - it.orig.h)
          setLive({ id: it.id, rect: { x, y, w: it.orig.w, h: it.orig.h } })
        }
      } else if (it.mode === 'zoomMoving') {
        const { w, h } = it.orig
        const x = clamp(p.x - it.grab.dx, 0, 1 - w)
        const y = clamp(p.y - it.grab.dy, 0, 1 - h)
        setZoomLive({ x, y, w, h })
      } else if (it.mode === 'zoomResizing') {
        setZoomLive(resizeZoomRegion(it.handle, it.orig, p))
      } else {
        // resizing
        const o = it.orig
        const right = o.x + o.w
        const bottom = o.y + o.h
        let { x, y, w, h } = o
        if (it.handle.includes('w')) { x = Math.min(p.x, right - MIN); w = right - x }
        if (it.handle.includes('e')) { w = Math.max(MIN, p.x - o.x) }
        if (it.handle.includes('n')) { y = Math.min(p.y, bottom - MIN); h = bottom - y }
        if (it.handle.includes('s')) { h = Math.max(MIN, p.y - o.y) }
        x = clamp(x, 0, 1); y = clamp(y, 0, 1)
        w = clamp(w, MIN, 1 - x); h = clamp(h, MIN, 1 - y)
        setLive({ id: it.id, rect: { x, y, w, h } })
      }
    },
    [toNorm],
  )

  const onMouseUp = useCallback(() => {
    const it = interaction.current
    interaction.current = null

    // Arrows accept thin bboxes (near-horizontal/vertical strokes), so they
    // gate on diagonal length; hotspot/tooltip keep the both-axes minimum.
    const isArrow = tool === 'arrow'
    const bigEnough = draft
      ? isArrow
        ? Math.hypot(draft.w, draft.h) > 0.02
        : draft.w > 0.01 && draft.h > 0.01
      : false
    if (it?.mode === 'drawing' && draft && bigEnough) {
      // No color/beaconStyle stamp: new elements inherit the demo-level style
      // until the user customizes them in the inspector. Hotspot/tooltip seed
      // an empty card (their callout sits beside the element); arrows stay
      // pure annotations until a card is added in the inspector.
      const { dir, ...rect } = draft
      // On a clip step, new elements pause the footage by default ("Pause
      // video") so viewers get a chance to read before the timeline moves on;
      // the inspector toggle opts out per element. Stills never gate.
      const gate = stepIsClip ? { pauseClip: true as const } : {}
      const el: StepElement = isArrow
        ? {
            type: 'arrow',
            id: crypto.randomUUID(),
            x: rect.x,
            y: rect.y,
            // Clamp each axis so the SVG box never fully collapses.
            w: Math.max(rect.w, 0.004),
            h: Math.max(rect.h, 0.004),
            arrowDir: dir ?? 'se',
            clickAdvance: false,
            ...gate,
          }
        : {
            type: tool === 'tooltip' ? 'tooltip' : 'hotspot',
            id: crypto.randomUUID(),
            ...rect,
            label: '',
            clickAdvance: false,
            card: { showNext: false, title: '', body: '' },
            ...gate,
          }
      onChange({ ...step, hotspots: [...step.hotspots, el] })
      onSelectElement(el.id)
    } else if (it && (it.mode === 'moving' || it.mode === 'resizing') && live) {
      if (it.mode === 'moving' && !it.moved) {
        // pure click — selection already handled on mousedown
      } else {
        onChange({
          ...step,
          hotspots: step.hotspots.map((h) => (h.id === live.id ? { ...h, ...live.rect } : h)),
        })
      }
    } else if (it && (it.mode === 'zoomMoving' || it.mode === 'zoomResizing') && zoomLive) {
      if (zoomOverride) zoomOverride.onChange(zoomLive)
      else onChange({ ...step, zoom: { ...(step.zoom ?? { enabled: true }), enabled: true, region: zoomLive } })
    }
    setDraft(null)
    setLive(null)
    setZoomLive(null)
  }, [draft, live, zoomLive, step, tool, stepIsClip, onChange, onSelectElement, zoomOverride])

  // Inline-edit the selected beacon's callout text from the on-canvas preview.
  const updateCard = useCallback(
    (id: string, patch: Partial<ElementCard>) => {
      onChange({
        ...step,
        hotspots: step.hotspots.map((h) => (h.id === id ? { ...h, card: { ...(h.card ?? {}), ...patch } } : h)),
      })
    },
    [step, onChange],
  )

  // Inline-edit a modal element's copy/CTA and media from the on-canvas modal.
  const updateModal = useCallback(
    (id: string, patch: Partial<ElementModal>) => {
      onChange({
        ...step,
        hotspots: step.hotspots.map((h) => (h.id === id ? { ...h, modal: { ...(h.modal ?? {}), ...patch } } : h)),
      })
    },
    [step, onChange],
  )
  const updateMedia = useCallback(
    (id: string, patch: Partial<ElementMedia>) => {
      onChange({
        ...step,
        hotspots: step.hotspots.map((h) => (h.id === id ? { ...h, media: { ...(h.media ?? { kind: 'image' as const }), ...patch } } : h)),
      })
    },
    [step, onChange],
  )

  // Floating slider: set magnification (keeps the zoom box centered on its center).
  const setZoomScale = useCallback(
    (scale: number) => {
      const cur = zoomRegion ?? defaultZoomRegion()
      const w = clamp(1 / scale, ZOOM_MIN_W, ZOOM_MAX_W)
      const x = clamp(cur.x + cur.w / 2 - w / 2, 0, 1 - w)
      const y = clamp(cur.y + cur.h / 2 - w / 2, 0, 1 - w)
      const region = { x, y, w, h: w }
      if (zoomOverride) zoomOverride.onChange(region)
      else onChange({ ...step, zoom: { ...(step.zoom ?? { enabled: true }), enabled: true, region } })
    },
    [step, onChange, zoomRegion, zoomOverride],
  )

  const disableZoom = useCallback(() => {
    if (zoomOverride) zoomOverride.onChange(null)
    else onChange({ ...step, zoom: { ...(step.zoom ?? { enabled: false }), enabled: false } })
  }, [step, onChange, zoomOverride])

  useEffect(() => {
    if (!stageEl) return
    const ro = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect.height
      if (h) setStageH(h)
    })
    ro.observe(stageEl)
    return () => ro.disconnect()
  }, [stageEl])

  // Square-unit viewBox scale for arrow graphics (see ArrowGraphic).
  const canvasAspect = step.image_width && step.image_height ? step.image_width / step.image_height : 16 / 9

  // While a clip plays, hide out-of-window elements — but never the selected one.
  const shown = (el: StepElement) => el.id === selectedElementId || !hideElement?.(el)
  const regionEls = step.hotspots.filter((el) => isRegionElement(el) && shown(el))
  const modalEl = step.hotspots.find((el) => !isRegionElement(el) && shown(el))
  const zoomRect: ZoomRegion = zoomLive ?? zoomRegion ?? defaultZoomRegion()
  const zoomPct = Math.round(zoomScaleFromRegion(zoomRect) * 100)

  return (
    <div ref={setStageEl} className="flex h-full p-4 overflow-auto" style={{ background: 'var(--bg)' }}>
      {/* Auto margins center the frame when it fits but collapse when it does
          not, keeping the top reachable (flex centering would push it above
          the scroll origin). */}
      <div
        ref={ref}
        className="relative select-none m-auto"
        style={{ cursor: drawMode ? 'crosshair' : 'default', maxWidth: '100%' }}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={step.image_url}
          alt={step.title || 'Step'}
          draggable={false}
          className="block max-w-full rounded-lg"
          style={{ maxHeight: stageH ?? 'calc(100vh - 200px)', boxShadow: '0 4px 24px rgba(0,0,0,0.2)', opacity: underlay ? 0 : 1 }}
        />

        {/* Media underlay (e.g. a clip's <video>) sized to the poster box. Non-
            interactive so element drawing still works; interactive bits inside
            (a control bar) re-enable pointer events themselves. */}
        {underlay && (
          <div className="absolute inset-0 rounded-lg overflow-hidden" style={{ pointerEvents: 'none' }}>{underlay}</div>
        )}

        {/* Backdrop dims first so every element and control paints above them. */}
        {regionEls
          .filter((el) => el.backdrop === true)
          .map((el) => {
            const r = rectOf(el)
            return <BackdropCutout key={`backdrop-${el.id}`} x={r.x} y={r.y} w={r.w} h={r.h} />
          })}

        {/* Region elements: spotlight brackets + selection chrome, matching the
            player. Point-region bracket suppression is hotspot-only — a tiny
            tooltip has no dot, so its brackets must stay. */}
        {regionEls.map((el) => {
          const r = rectOf(el)
          const selected = el.id === selectedElementId
          const accent = el.color || demoStyle?.color || '#FA7A05'
          const kind2 = elementKind(el)
          const isHotspot = kind2 === 'hotspot'
          const spotlightOn = kind2 !== 'arrow' && (el.spotlight ?? true) && !(isHotspot && isPointRegion(r))
          return (
            <div
              key={el.id}
              data-element={el.id}
              className="absolute"
              style={{
                left: `${r.x * 100}%`,
                top: `${r.y * 100}%`,
                width: `${r.w * 100}%`,
                height: `${r.h * 100}%`,
                borderRadius: 14,
                cursor: 'move',
                zIndex: selected ? 10 : 1,
              }}
            >
              {kind2 === 'arrow' && (
                <ArrowGraphic
                  // Remount on look/geometry changes so the draw-in replays live.
                  key={`${el.arrowLook ?? 'solid'}-${el.arrowDir ?? 'se'}-${el.arrowStyle ?? 'straight'}`}
                  w={r.w}
                  h={r.h}
                  dir={el.arrowDir ?? 'se'}
                  curved={el.arrowStyle === 'curved'}
                  accent={accent}
                  aspect={canvasAspect}
                  look={el.arrowLook}
                />
              )}
              {spotlightOn && <SpotlightBrackets accent={accent} />}
              {el.label && spotlightOn && (
                <span
                  data-element={el.id}
                  className="absolute -top-2 -left-2 px-1.5 py-0.5 rounded text-[10px] font-bold text-white pointer-events-none"
                  style={{ background: accent }}
                >
                  {el.label}
                </span>
              )}

              {selected && <SelectionChrome onEdit={() => onEditElement(el.id)} onDelete={() => onDeleteElement(el.id)} />}
            </div>
          )
        })}

        {/* Hotspot big dots, matching the player. A manually-dragged card
            re-anchors the dot to the region edge facing it. The selected
            hotspot's dot is rendered by its editable card preview below
            instead (when it has a card), so it is skipped here. */}
        {regionEls
          .filter((el) => elementKind(el) === 'hotspot' && !(el.id === selectedElementId && el.card))
          .map((el) => {
            const r = rectOf(el)
            const manual = el.card?.x != null && el.card?.y != null
            const { side, align } = manual
              ? manualDotPlacement(r, el.card!.x!, el.card!.y!)
              : resolvePlacement(el.card?.placement, r.x + r.w / 2, r.y + r.h / 2)
            const anchor = dotAnchor(r, side, align)
            const accent = el.color || demoStyle?.color || '#FA7A05'
            const style = el.beaconStyle ?? demoStyle?.beaconStyle ?? 'pulse'
            return (
              <div
                key={`dot-${el.id}`}
                className="absolute pointer-events-none"
                style={{ left: `${anchor.x * 100}%`, top: `${anchor.y * 100}%`, transform: 'translate(-50%, -50%)', zIndex: 12 }}
              >
                <BigDot accent={accent} style={style} />
              </div>
            )
          })}

        {draft && (
          <div
            className="absolute pointer-events-none"
            style={{
              left: `${draft.x * 100}%`,
              top: `${draft.y * 100}%`,
              width: `${draft.w * 100}%`,
              height: `${draft.h * 100}%`,
              borderRadius: 14,
              border: `2px dashed ${SEL}`,
              background: 'rgba(139,92,246,0.08)',
            }}
          >
            {tool === 'arrow' && (
              <ArrowGraphic w={draft.w} h={draft.h} dir={draft.dir ?? 'se'} accent={SEL} aspect={canvasAspect} />
            )}
          </div>
        )}

        {/* Edit-only zoom-area box: shows the region the player zooms into.
            Draggable to reposition, corner-resizable to set the magnification. */}
        {zoomOn && (
          <div
            data-zoom-body
            className="absolute"
            style={{
              left: `${zoomRect.x * 100}%`,
              top: `${zoomRect.y * 100}%`,
              width: `${zoomRect.w * 100}%`,
              height: `${zoomRect.h * 100}%`,
              borderRadius: 12,
              border: `2px dashed ${ZOOM}`,
              background: rgba(ZOOM, 0.08),
              cursor: 'move',
              zIndex: 8,
              pointerEvents: drawMode ? 'none' : 'auto',
            }}
          >
            <span
              data-zoom-body
              className="absolute -top-2.5 left-2 px-1.5 py-0.5 rounded text-[10px] font-bold text-white pointer-events-none"
              style={{ background: ZOOM }}
            >
              {zoomPct}%
            </span>
            {(['nw', 'ne', 'sw', 'se'] as const).map((c) => (
              <span
                key={c}
                data-zoom-handle={c}
                className="absolute rounded-sm"
                style={{ width: 12, height: 12, background: '#fff', border: `2px solid ${ZOOM}`, ...handlePosition(c), cursor: handleCursor(c), zIndex: 9 }}
              />
            ))}
          </div>
        )}

        {/* Floating magnification control, anchored over the screenshot. */}
        {zoomOn && (
          <div className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5" style={{ bottom: 12, zIndex: 40 }} onMouseDown={(e) => e.stopPropagation()}>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium" style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', color: 'var(--text-muted)', boxShadow: 'var(--sh-sm)' }}>
              {t('studio.zoomRegionHint')}
            </span>
            <div className="flex items-center gap-3 px-3 py-2 rounded-full" style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-md)' }}>
              <input
                type="range"
                min={1.1}
                max={3}
                step={0.1}
                value={zoomScaleFromRegion(zoomRect)}
                aria-label={t('studio.zoomMagnification')}
                onChange={(e) => setZoomScale(Number(e.target.value))}
                style={{ accentColor: ZOOM, width: 140 }}
              />
              <span className="text-[12px] font-semibold tabular-nums w-10 text-right" style={{ color: 'var(--text)' }}>{zoomPct}%</span>
              <button
                onClick={disableZoom}
                className="w-7 h-7 grid place-items-center rounded-md"
                style={{ color: '#dc2626' }}
                title={t('studio.zoomRemove')}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" /></svg>
              </button>
            </div>
          </div>
        )}

        {/* Editable callout preview for the selected region element that has a card. */}
        {(() => {
          const sel = selectedElementId ? step.hotspots.find((h) => h.id === selectedElementId) : null
          if (!sel || !sel.card || !isRegionElement(sel)) return null
          const r = rectOf(sel)
          const manual = sel.card.x != null && sel.card.y != null
          const { side, align } = manual
            ? manualDotPlacement(r, sel.card.x!, sel.card.y!)
            : resolvePlacement(sel.card.placement, r.x + r.w / 2, r.y + r.h / 2)
          const anchor = dotAnchor(r, side, align)
          return (
            <ElementCardView
              element={{ ...sel, ...r }}
              ax={manual ? sel.card.x! : anchor.x}
              ay={manual ? sel.card.y! : anchor.y}
              manual={manual}
              containerRef={ref}
              onAdvance={() => {}}
              editable
              onChange={(patch) => updateCard(sel.id, patch)}
              demoStyle={demoStyle}
              anchor={{
                ax: anchor.x,
                ay: anchor.y,
                side,
                align,
                showDot: elementKind(sel) === 'hotspot',
                accent: sel.color || demoStyle?.color || '#FA7A05',
                beaconStyle: sel.beaconStyle ?? demoStyle?.beaconStyle ?? 'pulse',
                region: r,
              }}
              stepIndex={stepIndex}
              stepTotal={stepTotal}
              stepIsClip={stepIsClip}
              sections={sections}
            />
          )
        })()}

        {/* Modal element preview (media / text), centered over the screenshot */}
        {modalEl && (
          <ModalView
            element={modalEl}
            onAction={() => {}}
            editable
            demoStyle={demoStyle}
            editor={{
              selected: modalEl.id === selectedElementId,
              onSelect: () => onSelectElement(modalEl.id),
              onEdit: () => onEditElement(modalEl.id),
              onDelete: () => onDeleteElement(modalEl.id),
            }}
            onChangeModal={(p) => updateModal(modalEl.id, p)}
            onChangeMedia={(p) => updateMedia(modalEl.id, p)}
            onUploadMedia={onUploadMedia}
            onRequestLibrary={onRequestModalMedia ? () => onRequestModalMedia(modalEl.id) : undefined}
            stepIsClip={stepIsClip}
            sections={sections}
          />
        )}

        {/* Demo-level card previews (welcome / exit / tour), aligned to the screenshot. */}
        {cardOverlay}
      </div>
    </div>
  )
}

// The selected-region chrome: dashed frame, corner brackets, resize handles,
// a (decorative) rotate handle, and the floating edit / delete actions.
function SelectionChrome({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <>
      {/* dashed selection frame */}
      <span className="absolute pointer-events-none" style={{ inset: -5, borderRadius: 16, border: `1.5px dashed ${SEL}` }} />

      {/* corner focus brackets */}
      {(['nw', 'ne', 'sw', 'se'] as const).map((c) => (
        <span key={c} className="absolute pointer-events-none" style={bracketStyle(c)} />
      ))}

      {/* resize handles */}
      {HANDLES.map((hd) => (
        <span
          key={hd}
          data-handle={hd}
          className="absolute rounded-sm"
          style={{ width: 10, height: 10, background: '#fff', border: `1.5px solid ${SEL}`, ...handlePosition(hd), cursor: handleCursor(hd), zIndex: 20 }}
        />
      ))}

      {/* floating edit / delete (one-click) */}
      <div className="absolute" style={{ top: -2, right: -44, zIndex: 30 }}>
        <FloatingActions onEdit={onEdit} onDelete={onDelete} />
      </div>
    </>
  )
}

function FloatingActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  const { t } = useTranslation()
  const stop = (e: React.MouseEvent) => { e.stopPropagation(); e.preventDefault() }
  return (
    <div className="flex flex-col gap-1 p-1 rounded-lg" style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-md)' }}>
      <button onMouseDown={stop} onClick={onEdit} className="w-7 h-7 grid place-items-center rounded-md" style={{ color: 'var(--text)' }} title={t('studio.editElement')}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
      </button>
      <button onMouseDown={stop} onClick={onDelete} className="w-7 h-7 grid place-items-center rounded-md" style={{ color: '#dc2626' }} title={t('studio.delete')}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" /></svg>
      </button>
    </div>
  )
}

function bracketStyle(c: 'nw' | 'ne' | 'sw' | 'se'): React.CSSProperties {
  const len = 14
  const off = -9
  const base: React.CSSProperties = { width: len, height: len, borderColor: '#5b5b66', borderStyle: 'solid', borderWidth: 0 }
  const map: Record<typeof c, React.CSSProperties> = {
    nw: { top: off, left: off, borderTopWidth: 2.5, borderLeftWidth: 2.5, borderTopLeftRadius: 4 },
    ne: { top: off, right: off, borderTopWidth: 2.5, borderRightWidth: 2.5, borderTopRightRadius: 4 },
    sw: { bottom: off, left: off, borderBottomWidth: 2.5, borderLeftWidth: 2.5, borderBottomLeftRadius: 4 },
    se: { bottom: off, right: off, borderBottomWidth: 2.5, borderRightWidth: 2.5, borderBottomRightRadius: 4 },
  }
  return { ...base, ...map[c] }
}

function handlePosition(h: Handle): React.CSSProperties {
  const edge = -5
  const mid = 'calc(50% - 5px)'
  const map: Record<Handle, React.CSSProperties> = {
    nw: { top: edge, left: edge },
    n: { top: edge, left: mid },
    ne: { top: edge, right: edge },
    e: { top: mid, right: edge },
    se: { bottom: edge, right: edge },
    s: { bottom: edge, left: mid },
    sw: { bottom: edge, left: edge },
    w: { top: mid, left: edge },
  }
  return map[h]
}

function handleCursor(h: Handle): string {
  const map: Record<Handle, string> = {
    nw: 'nwse-resize', se: 'nwse-resize',
    ne: 'nesw-resize', sw: 'nesw-resize',
    n: 'ns-resize', s: 'ns-resize',
    e: 'ew-resize', w: 'ew-resize',
  }
  return map[h]
}
