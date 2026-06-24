'use client'

import { useRef, useState, useCallback } from 'react'
import type { ReactNode } from 'react'
import type { DemoStep, StepElement, ElementCard } from '@/lib/studio/types'
import type { EditorTool } from './EditorToolbar'
import { ElementCardView } from '@/components/studio/player/ElementOverlay'

type Rect = { x: number; y: number; w: number; h: number }
type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

type Interaction =
  | { mode: 'drawing'; start: { x: number; y: number } }
  | { mode: 'moving'; id: string; grab: { dx: number; dy: number }; orig: Rect; moved: boolean; sx: number; sy: number }
  | { mode: 'resizing'; id: string; handle: Handle; orig: Rect }

const MIN = 0.02
const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)

// Renders a step's screenshot and lets the user draw, select, move and resize
// on-screen elements. Geometry is stored normalized (0..1).
export default function StepCanvas({
  step,
  tool,
  selectedElementId,
  onSelectElement,
  onChange,
  cardOverlay,
}: {
  step: DemoStep
  tool: EditorTool
  selectedElementId: string | null
  onSelectElement: (id: string | null) => void
  onChange: (step: DemoStep) => void
  /** Demo-level card previews (welcome / exit / tour) drawn over the screenshot. */
  cardOverlay?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<Rect | null>(null)
  const [live, setLive] = useState<{ id: string; rect: Rect } | null>(null)
  const interaction = useRef<Interaction | null>(null)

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
        return
      }

      // Empty canvas
      if (tool === 'addHotspot') {
        interaction.current = { mode: 'drawing', start: p }
        setDraft({ x: p.x, y: p.y, w: 0, h: 0 })
        onSelectElement(null)
      } else {
        onSelectElement(null)
      }
    },
    [toNorm, tool, step.hotspots, selectedElementId, onSelectElement],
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
      const el: StepElement = { type: 'beacon', id: crypto.randomUUID(), ...draft, label: '', clickAdvance: false }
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
  }, [draft, live, step, onChange, onSelectElement])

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

  return (
    <div className="flex items-center justify-center h-full p-4 overflow-auto" style={{ background: 'var(--bg)' }}>
      <div
        ref={ref}
        className="relative select-none"
        style={{ cursor: tool === 'addHotspot' ? 'crosshair' : 'default', maxWidth: '100%' }}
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

        {step.hotspots.map((el) => {
          const r = rectOf(el)
          const selected = el.id === selectedElementId
          const hasCard = !!(el.card?.title || el.card?.body)
          const accent = el.color || '#FA7A05'
          const round = el.beaconStyle === 'marker' ? 999 : 6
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
                borderRadius: round,
                border: `2px solid ${accent}`,
                background: hexToRgba(accent, selected ? 0.18 : 0.12),
                boxShadow: selected ? `0 0 0 4px ${hexToRgba(accent, 0.18)}` : 'none',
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
              {hasCard && (
                <span className="absolute -top-2 -right-2 text-[10px] pointer-events-none" title="Has card">💬</span>
              )}

              {selected &&
                HANDLES.map((hd) => (
                  <span
                    key={hd}
                    data-handle={hd}
                    className="absolute bg-white rounded-sm"
                    style={{
                      width: 10,
                      height: 10,
                      border: '1.5px solid #F47B20',
                      ...handlePosition(hd),
                      cursor: handleCursor(hd),
                      zIndex: 20,
                    }}
                  />
                ))}
            </div>
          )
        })}

        {draft && (
          <div
            className="absolute rounded-md pointer-events-none"
            style={{
              left: `${draft.x * 100}%`,
              top: `${draft.y * 100}%`,
              width: `${draft.w * 100}%`,
              height: `${draft.h * 100}%`,
              border: '2px dashed #F47B20',
              background: 'rgba(244,123,32,0.1)',
            }}
          />
        )}

        {/* Editable callout preview for the selected beacon that has a card. */}
        {(() => {
          const sel = selectedElementId ? step.hotspots.find((h) => h.id === selectedElementId) : null
          if (!sel || !sel.card) return null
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

        {/* Demo-level card previews (welcome / exit / tour), aligned to the screenshot. */}
        {cardOverlay}
      </div>
    </div>
  )
}

// Tint a hex colour to an rgba() string. Falls back to brand orange on bad input.
function hexToRgba(hex: string, alpha: number): string {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  if (!m) return `rgba(250,122,5,${alpha})`
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16))
  return `rgba(${r},${g},${b},${alpha})`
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
