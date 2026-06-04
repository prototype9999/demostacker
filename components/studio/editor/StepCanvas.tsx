'use client'

import { useRef, useState, useCallback } from 'react'
import type { DemoStep, Hotspot } from '@/lib/studio/types'

// Renders a step's screenshot and lets the user draw highlight rectangles by
// dragging, or select an existing one. Geometry is stored normalized (0..1).
export default function StepCanvas({
  step,
  selectedHotspotId,
  onSelectHotspot,
  onChange,
}: {
  step: DemoStep
  selectedHotspotId: string | null
  onSelectHotspot: (id: string | null) => void
  onChange: (step: DemoStep) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const startRef = useRef<{ x: number; y: number } | null>(null)

  const toNorm = useCallback((e: React.MouseEvent) => {
    const rect = ref.current!.getBoundingClientRect()
    return {
      x: Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1),
      y: Math.min(Math.max((e.clientY - rect.top) / rect.height, 0), 1),
    }
  }, [])

  const onMouseDown = useCallback(
    (e: React.MouseEvent) => {
      // Ignore drags that begin on an existing hotspot (those select instead).
      if ((e.target as HTMLElement).dataset.hotspot) return
      const p = toNorm(e)
      startRef.current = p
      setDraft({ x: p.x, y: p.y, w: 0, h: 0 })
      onSelectHotspot(null)
    },
    [toNorm, onSelectHotspot],
  )

  const onMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!startRef.current) return
      const p = toNorm(e)
      const s = startRef.current
      setDraft({
        x: Math.min(s.x, p.x),
        y: Math.min(s.y, p.y),
        w: Math.abs(p.x - s.x),
        h: Math.abs(p.y - s.y),
      })
    },
    [toNorm],
  )

  const onMouseUp = useCallback(() => {
    if (draft && draft.w > 0.01 && draft.h > 0.01) {
      const hotspot: Hotspot = {
        id: crypto.randomUUID(),
        ...draft,
        label: '',
        tooltip: '',
      }
      onChange({ ...step, hotspots: [...step.hotspots, hotspot] })
      onSelectHotspot(hotspot.id)
    }
    startRef.current = null
    setDraft(null)
  }, [draft, step, onChange, onSelectHotspot])

  return (
    <div className="flex items-center justify-center h-full p-4 overflow-auto" style={{ background: 'var(--bg)' }}>
      <div
        ref={ref}
        className="relative select-none"
        style={{ cursor: 'crosshair', maxWidth: '100%' }}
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

        {step.hotspots.map((h) => (
          <div
            key={h.id}
            data-hotspot="1"
            onMouseDown={(e) => {
              e.stopPropagation()
              onSelectHotspot(h.id)
            }}
            className="absolute rounded-md"
            style={{
              left: `${h.x * 100}%`,
              top: `${h.y * 100}%`,
              width: `${h.w * 100}%`,
              height: `${h.h * 100}%`,
              border: `2px solid ${h.id === selectedHotspotId ? '#F47B20' : '#6366F1'}`,
              background: h.id === selectedHotspotId ? 'rgba(244,123,32,0.15)' : 'rgba(99,102,241,0.12)',
              cursor: 'pointer',
            }}
          >
            {h.label && (
              <span className="absolute -top-2 -left-2 px-1.5 py-0.5 rounded text-[10px] font-bold text-white" style={{ background: '#6366F1' }}>
                {h.label}
              </span>
            )}
          </div>
        ))}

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
      </div>
    </div>
  )
}
