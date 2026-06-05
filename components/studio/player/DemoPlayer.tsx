'use client'

import { useState, useCallback, useEffect, useMemo } from 'react'
import type { DemoStep, IntroCard, ExitCard } from '@/lib/studio/types'
import { Beacon, ElementCardView, TravelingDot, IntroOverlay, ExitOverlay } from './ElementOverlay'

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)

/**
 * Subtle auto-zoom: a gentle scale (~12%) centered on the step's primary element,
 * translated so the element is roughly centered but the image still fully covers
 * the frame (no empty borders).
 */
function computeZoom(step: DemoStep): { scale: number; tx: number; ty: number } {
  const el = step.hotspots[0]
  if (!step.zoom?.enabled || !el) return { scale: 1, tx: 0, ty: 0 }
  const scale = step.zoom.scale ?? 1.12
  const cx = el.x + el.w / 2
  const cy = el.y + el.h / 2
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
}: {
  steps: DemoStep[]
  title?: string
  intro?: IntroCard | null
  outro?: ExitCard | null
}) {
  const [index, setIndex] = useState(0)
  const [started, setStarted] = useState(false)
  const [ended, setEnded] = useState(false)
  const total = steps.length
  const step = steps[index]
  const exitEnabled = !!outro?.enabled

  // Advance forward: step through, then reveal the exit card on the last step.
  const advance = useCallback(() => {
    if (index < total - 1) setIndex(index + 1)
    else if (exitEnabled) setEnded(true)
  }, [index, total, exitEnabled])

  const back = useCallback(() => {
    if (ended) setEnded(false)
    else setIndex((i) => Math.max(i - 1, 0))
  }, [ended])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') advance()
      if (e.key === 'ArrowLeft') back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [advance, back])

  const zoom = useMemo(() => (step ? computeZoom(step) : { scale: 1, tx: 0, ty: 0 }), [step])

  if (total === 0 || !step) {
    return (
      <div className="flex items-center justify-center h-full" style={{ color: 'var(--text-muted)' }}>
        This demo has no steps yet.
      </div>
    )
  }

  const aspect = step.image_width && step.image_height ? `${step.image_width}/${step.image_height}` : undefined
  const introVisible = !!intro?.enabled && !started && index === 0

  // Anchor (post-zoom, fraction of the frame) of the step's primary element.
  const primary = step.hotspots[0]
  const dot = primary
    ? {
        ax: clamp((primary.x + primary.w / 2) * zoom.scale + zoom.tx / 100, 0, 1),
        ay: clamp((primary.y + primary.h / 2) * zoom.scale + zoom.ty / 100, 0, 1),
      }
    : null

  return (
    <div className="flex flex-col h-full" style={{ background: 'var(--bg)' }}>
      {/* Stage */}
      <div className="flex-1 flex items-center justify-center p-4 overflow-hidden">
        <div className="relative inline-block">
          {/* Invisible sizer: gives the stage the image's box without being affected by zoom. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={step.image_url}
            alt=""
            aria-hidden
            className="block max-w-full max-h-[calc(100vh-220px)]"
            style={{ visibility: 'hidden', aspectRatio: aspect }}
          />

          {/* Clip layer: only the zoomed image + beacons are clipped to the frame. */}
          <div className="absolute inset-0 overflow-hidden rounded-lg" style={{ boxShadow: '0 8px 32px rgba(0,0,0,0.25)' }}>
            <div
              className="absolute inset-0"
              style={{
                transformOrigin: '0 0',
                transform: `translate(${zoom.tx}%, ${zoom.ty}%) scale(${zoom.scale})`,
                transition: 'transform 600ms cubic-bezier(.4,0,.2,1)',
                willChange: 'transform',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={step.image_url} alt={step.title || `Step ${index + 1}`} className="block w-full h-full" />
              {step.hotspots.map((el) => (
                <Beacon key={el.id} element={el} onAdvance={advance} />
              ))}
            </div>
          </div>

          {/* Overlay layer: NOT zoomed and NOT clipped — traveling dot + crisp cards. */}
          <div className="absolute inset-0 pointer-events-none">
            {dot && !introVisible && !ended && <TravelingDot ax={dot.ax} ay={dot.ay} />}
            {!introVisible && !ended &&
              step.hotspots.map((el) => {
                const ax = clamp((el.x + el.w / 2) * zoom.scale + zoom.tx / 100, 0, 1)
                const ay = clamp((el.y + el.h / 2) * zoom.scale + zoom.ty / 100, 0, 1)
                return <ElementCardView key={el.id} element={el} ax={ax} ay={ay} onAdvance={advance} />
              })}
          </div>

          {/* Welcome card */}
          {introVisible && intro && <IntroOverlay intro={intro} onStart={() => setStarted(true)} />}

          {/* Exit card */}
          {ended && outro && (
            <ExitOverlay outro={outro} onReplay={() => { setEnded(false); setIndex(0) }} />
          )}
        </div>
      </div>

      {/* Caption */}
      {(step.title || step.caption) && (
        <div className="px-6 pb-2 text-center">
          {step.title && <div className="font-semibold text-base" style={{ color: 'var(--text)' }}>{step.title}</div>}
          {step.caption && <div className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>{step.caption}</div>}
        </div>
      )}

      {/* Controls */}
      <div className="flex items-center justify-center gap-4 py-3 px-6" style={{ borderTop: '1px solid var(--border)' }}>
        <button
          onClick={back}
          disabled={index === 0 && !ended}
          className="px-4 py-1.5 rounded-md text-sm font-medium disabled:opacity-40"
          style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
        >
          ‹ Prev
        </button>

        <div className="flex items-center gap-1.5">
          {steps.map((s, i) => (
            <button
              key={s.id}
              onClick={() => { setEnded(false); setIndex(i) }}
              aria-label={`Go to step ${i + 1}`}
              className="w-2 h-2 rounded-full transition-all"
              style={{ background: i === index && !ended ? '#6366F1' : 'var(--border)', transform: i === index && !ended ? 'scale(1.4)' : 'none' }}
            />
          ))}
        </div>

        <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
          {index + 1} / {total}
        </span>

        <button
          onClick={advance}
          disabled={ended || (index === total - 1 && !exitEnabled)}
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
