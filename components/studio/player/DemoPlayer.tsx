'use client'

import { useState, useCallback, useEffect } from 'react'
import type { DemoStep } from '@/lib/studio/types'
import Hotspot from './Hotspot'

// Step-through viewer shared by the editor preview and the public share page (/d).
export default function DemoPlayer({
  steps,
  title,
}: {
  steps: DemoStep[]
  title?: string
}) {
  const [index, setIndex] = useState(0)
  const total = steps.length
  const step = steps[index]

  const go = useCallback(
    (delta: number) => setIndex((i) => Math.min(Math.max(i + delta, 0), total - 1)),
    [total],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go])

  if (total === 0 || !step) {
    return (
      <div className="flex items-center justify-center h-full" style={{ color: 'var(--text-muted)' }}>
        This demo has no steps yet.
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full" style={{ background: 'var(--bg)' }}>
      {/* Stage */}
      <div className="flex-1 flex items-center justify-center p-4 overflow-hidden">
        <div
          className="relative max-w-full max-h-full"
          style={{ aspectRatio: step.image_width && step.image_height ? `${step.image_width}/${step.image_height}` : undefined }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={step.image_url}
            alt={step.title || `Step ${index + 1}`}
            className="block max-w-full max-h-[calc(100vh-220px)] rounded-lg"
            style={{ boxShadow: '0 8px 32px rgba(0,0,0,0.25)' }}
          />
          {step.hotspots.map((h) => (
            <Hotspot key={h.id} hotspot={h} />
          ))}
        </div>
      </div>

      {/* Caption */}
      {(step.title || step.caption) && (
        <div className="px-6 pb-2 text-center">
          {step.title && (
            <div className="font-semibold text-base" style={{ color: 'var(--text)' }}>
              {step.title}
            </div>
          )}
          {step.caption && (
            <div className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
              {step.caption}
            </div>
          )}
        </div>
      )}

      {/* Controls */}
      <div
        className="flex items-center justify-center gap-4 py-3 px-6"
        style={{ borderTop: '1px solid var(--border)' }}
      >
        <button
          onClick={() => go(-1)}
          disabled={index === 0}
          className="px-4 py-1.5 rounded-md text-sm font-medium disabled:opacity-40"
          style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
        >
          ‹ Prev
        </button>

        <div className="flex items-center gap-1.5">
          {steps.map((s, i) => (
            <button
              key={s.id}
              onClick={() => setIndex(i)}
              aria-label={`Go to step ${i + 1}`}
              className="w-2 h-2 rounded-full transition-all"
              style={{ background: i === index ? '#6366F1' : 'var(--border)', transform: i === index ? 'scale(1.4)' : 'none' }}
            />
          ))}
        </div>

        <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
          {index + 1} / {total}
        </span>

        <button
          onClick={() => go(1)}
          disabled={index === total - 1}
          className="px-4 py-1.5 rounded-md text-sm font-semibold text-white disabled:opacity-40"
          style={{ background: '#6366F1' }}
        >
          Next ›
        </button>
      </div>

      {title && <span className="sr-only">{title}</span>}
    </div>
  )
}
