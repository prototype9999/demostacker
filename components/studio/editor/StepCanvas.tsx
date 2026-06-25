'use client'

import { useRef, useState, useCallback } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { DemoStep, StepElement, ElementCard } from '@/lib/studio/types'
import { elementKind, isRegionElement } from '@/lib/studio/types'
import type { EditorTool } from './EditorToolbar'
import { ElementCardView, ModalView, rgba } from '@/components/studio/player/ElementOverlay'

type Rect = { x: number; y: number; w: number; h: number }
type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

type Interaction =
  | { mode: 'drawing'; start: { x: number; y: number } }
  | { mode: 'moving'; id: string; grab: { dx: number; dy: number }; orig: Rect; moved: boolean; sx: number; sy: number }
  | { mode: 'resizing'; id: string; handle: Handle; orig: Rect }

const MIN = 0.02
const SEL = '#8b5cf6' // violet selection chrome
const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)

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
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<Rect | null>(null)
  const [live, setLive] = useState<{ id: string; rect: Rect } | null>(null)
  const interaction = useRef<Interaction | null>(null)
  const drawMode = tool === 'hotspot' || tool === 'tooltip'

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

      // Empty canvas
      if (drawMode) {
        interaction.current = { mode: 'drawing', start: p }
        setDraft({ x: p.x, y: p.y, w: 0, h: 0 })
        onSelectElement(null)
      } else {
        onSelectElement(null)
      }
    },
    [toNorm, drawMode, step.hotspots, selectedElementId, onSelectElement],
  )

  const onMouseMove = useCallback(
    (e: React.MouseEvent) => {
      const it = interaction.current
      if (!it) return
      const p = toNorm(e)

      if (it.mode === 'drawing') {
        setDraft({
          x: Math.min(it.start.x, p.x),
          y: Math.min(it.start.y, p.y),
          w: Math.abs(p.x - it.start.x),
          h: Math.abs(p.y - it.start.y),
        })
      } else if (it.mode === 'moving') {
        if (!it.moved && Math.hypot(e.clientX - it.sx, e.clientY - it.sy) > 3) it.moved = true
        if (it.moved) {
          const x = clamp(p.x - it.grab.dx, 0, 1 - it.orig.w)
          const y = clamp(p.y - it.grab.dy, 0, 1 - it.orig.h)
          setLive({ id: it.id, rect: { x, y, w: it.orig.w, h: it.orig.h } })
        }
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

    if (it?.mode === 'drawing' && draft && draft.w > 0.01 && draft.h > 0.01) {
      const isTooltip = tool === 'tooltip'
      const el: StepElement = {
        type: isTooltip ? 'tooltip' : 'hotspot',
        id: crypto.randomUUID(),
        ...draft,
        label: '',
        clickAdvance: false,
        color: '#FA7A05',
        beaconStyle: 'pulse',
        ...(isTooltip ? { card: { showNext: false, title: '', body: '' } } : {}),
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
    }
    setDraft(null)
    setLive(null)
  }, [draft, live, step, tool, onChange, onSelectElement])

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

  const regionEls = step.hotspots.filter(isRegionElement)
  const modalEl = step.hotspots.find((el) => !isRegionElement(el))

  return (
    <div className="flex items-center justify-center h-full p-4 overflow-auto" style={{ background: 'var(--bg)' }}>
      <div
        ref={ref}
        className="relative select-none"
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
          className="block max-w-full max-h-[calc(100vh-200px)] rounded-lg"
          style={{ boxShadow: '0 4px 24px rgba(0,0,0,0.2)' }}
        />

        {/* Region elements: pulsing highlight + beacon dot + selection chrome */}
        {regionEls.map((el) => {
          const r = rectOf(el)
          const selected = el.id === selectedElementId
          const accent = el.color || '#FA7A05'
          const style = el.beaconStyle ?? 'pulse'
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
                border: `2.5px solid ${rgba(accent, 0.85)}`,
                background: rgba(accent, 0.07),
                cursor: 'move',
                zIndex: selected ? 10 : 1,
              }}
            >
              {el.label && (
                <span
                  data-element={el.id}
                  className="absolute -top-2 -left-2 px-1.5 py-0.5 rounded text-[10px] font-bold text-white pointer-events-none"
                  style={{ background: accent }}
                >
                  {el.label}
                </span>
              )}
              {/* beacon dot (bottom-right) */}
              <span data-element={el.id} className="absolute pointer-events-none" style={{ right: -9, bottom: -9, width: 18, height: 18 }}>
                <span
                  className="absolute rounded-full"
                  style={
                    style === 'outline'
                      ? { inset: 0, background: '#fff', border: `3px solid ${accent}` }
                      : { inset: 0, background: accent, boxShadow: `0 0 0 4px ${rgba(accent, 0.22)}` }
                  }
                />
              </span>

              {selected && <SelectionChrome onEdit={() => onEditElement(el.id)} onDelete={() => onDeleteElement(el.id)} />}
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
          />
        )}

        {/* Editable callout preview for the selected region element that has a card. */}
        {(() => {
          const sel = selectedElementId ? step.hotspots.find((h) => h.id === selectedElementId) : null
          if (!sel || !sel.card || !isRegionElement(sel)) return null
          const r = rectOf(sel)
          const manual = sel.card.x != null && sel.card.y != null
          return (
            <ElementCardView
              element={{ ...sel, ...r }}
              ax={manual ? sel.card.x! : r.x + r.w / 2}
              ay={manual ? sel.card.y! : r.y + r.h / 2}
              manual={manual}
              containerRef={ref}
              onAdvance={() => {}}
              editable
              onChange={(patch) => updateCard(sel.id, patch)}
            />
          )
        })()}

        {/* Modal element preview (media / text), centered over the screenshot */}
        {modalEl && (
          <div
            data-element={modalEl.id}
            onMouseDown={(e) => { e.stopPropagation(); onSelectElement(modalEl.id) }}
            className="absolute inset-0"
            style={{ zIndex: 12 }}
          >
            <ModalView element={modalEl} onAdvance={() => {}} editable />
            {modalEl.id === selectedElementId && (
              <div className="absolute" style={{ top: 12, right: 12 }}>
                <FloatingActions onEdit={() => onEditElement(modalEl.id)} onDelete={() => onDeleteElement(modalEl.id)} />
              </div>
            )}
          </div>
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

      {/* decorative rotate handle */}
      <span
        className="absolute grid place-items-center rounded-full pointer-events-none"
        style={{ top: -26, right: -10, width: 20, height: 20, background: '#fff', border: `1.5px solid ${SEL}`, color: SEL }}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 3v5h-5" /></svg>
      </span>

      {/* floating edit / delete */}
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
