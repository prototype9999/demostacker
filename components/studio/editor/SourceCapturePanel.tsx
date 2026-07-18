'use client'

import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { DemoAsset, DemoStep } from '@/lib/studio/types'
import { MIN_CLIP_LEN, fmt } from '@/lib/studio/clip-ops'
import { startPointerDrag } from './trackDrag'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const r1 = (n: number) => Math.round(n * 10) / 10
/** Tenths formatter for the range chip — trims read better as "4.3s" than "0:04". */
const fmtT = (s: number) => `${(Math.round(s * 10) / 10).toFixed(1)}s`

export interface SourceCapturePanelProps {
  asset: DemoAsset
  steps: DemoStep[]
  detecting: boolean
  capturing: boolean
  videoRef: RefObject<HTMLVideoElement | null>
  sourceTime: number
  sourceDur: number
  /** Pending capture range in source seconds, or null before metadata loads. */
  range: { in: number; out: number } | null
  onRangeChange: (r: { in: number; out: number }) => void
  onTimeUpdate: (t: number) => void
  onLoadedMetadata: (d: number) => void
  onAutoDetect: () => void
  onCapture: () => void
  onSelectStep: (index: number) => void
  /** 'clip' (Video Mix, default): mark a range → clip step. 'frames'
   *  (Standard): scrub → capture the current frame as a still step. */
  mode?: 'clip' | 'frames'
}

/**
 * The source view: play the original recording and turn it into steps. In
 * 'clip' mode (Video Mix) mark an exact in/out range on the scrubber strip
 * (drag the handles or stamp Set start / Set end at the playhead), preview it,
 * then capture it as a clip step — steps already cut from this source show as
 * slim bars for context. In 'frames' mode (Standard) scrub to any moment and
 * capture that frame as a still step; auto-detect works in both.
 */
export default function SourceCapturePanel({
  asset,
  steps,
  detecting,
  capturing,
  videoRef,
  sourceTime,
  sourceDur,
  range,
  onRangeChange,
  onTimeUpdate,
  onLoadedMetadata,
  onAutoDetect,
  onCapture,
  onSelectStep,
  mode = 'clip',
}: SourceCapturePanelProps) {
  const { t } = useTranslation()
  const stripRef = useRef<HTMLDivElement | null>(null)
  const [playing, setPlaying] = useState(false)
  // While previewing the range: pause when the playhead reaches this time.
  const previewUntil = useRef<number | null>(null)

  const dur = sourceDur > 0 ? sourceDur : 0
  const safeDur = Math.max(dur, 0.1)

  const toSec = (clientX: number): number => {
    const rect = stripRef.current?.getBoundingClientRect()
    if (!rect) return 0
    return clamp(((clientX - rect.left) / (rect.width || 1)) * safeDur, 0, safeDur)
  }

  const seekTo = (t: number) => {
    const v = videoRef.current
    if (!v) return
    try { v.currentTime = t } catch { /* not ready */ }
    onTimeUpdate(t)
  }

  const togglePlay = () => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) { previewUntil.current = null; v.play() } else { v.pause() }
  }

  const previewRange = () => {
    const v = videoRef.current
    if (!v || !range) return
    previewUntil.current = range.out
    seekTo(range.in)
    v.play()
  }

  const handleTime = (t: number) => {
    onTimeUpdate(t)
    if (previewUntil.current != null && t >= previewUntil.current) {
      previewUntil.current = null
      videoRef.current?.pause()
    }
  }

  const setStart = () => {
    if (dur <= 0) return
    const out = range ? range.out : Math.min(sourceTime + 5, dur)
    onRangeChange({ in: r1(clamp(sourceTime, 0, out - MIN_CLIP_LEN)), out: r1(out) })
  }

  const setEnd = () => {
    if (dur <= 0) return
    const end = clamp(sourceTime, MIN_CLIP_LEN, dur)
    const start = Math.min(range ? range.in : Math.max(0, end - 5), end - MIN_CLIP_LEN)
    onRangeChange({ in: r1(Math.max(0, start)), out: r1(end) })
  }

  // Drag a range handle; the video scrubs along so the edge frame is visible.
  const startHandleDrag = (e: React.PointerEvent, side: 'in' | 'out') => {
    if (!range) return
    e.preventDefault()
    e.stopPropagation()
    const snap = range
    startPointerDrag(e, {
      onMove: (ev) => {
        const tSec = toSec(ev.clientX)
        if (side === 'in') {
          const nIn = r1(clamp(tSec, 0, snap.out - MIN_CLIP_LEN))
          onRangeChange({ in: nIn, out: snap.out })
          seekTo(nIn)
        } else {
          const nOut = r1(clamp(tSec, snap.in + MIN_CLIP_LEN, safeDur))
          onRangeChange({ in: snap.in, out: nOut })
          seekTo(nOut)
        }
      },
    })
  }

  // Click / drag on the empty strip = seek (scrub).
  const onStripPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || dur <= 0) return
    seekTo(toSec(e.clientX))
    startPointerDrag(e, { onMove: (ev) => seekTo(toSec(ev.clientX)) })
  }

  const stepBars = steps
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.media_kind === 'clip' && s.clip?.src === asset.url)

  return (
    <div className="w-full flex flex-col" style={{ maxWidth: 1040 }}>
      {/* Detect bar */}
      <div className="flex items-center gap-3 mb-3 mx-auto px-3.5 py-2.5 rounded-2xl" style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-md)' }}>
        <div className="leading-tight pr-1">
          <div style={{ fontSize: 12.5, fontWeight: 700 }}>{t('studio.vmDetectBarTitle', { dur: fmt(dur || asset.duration || 0) })}</div>
          <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{t('studio.vmDetectBarSub')}</div>
        </div>
        <button onClick={onAutoDetect} disabled={detecting} className="btn btn-primary btn-sm">
          {detecting ? t('studio.autoDetecting') : t('studio.autoDetect')}
        </button>
      </div>

      {/* Player */}
      <div className="relative w-full overflow-hidden" style={{ aspectRatio: '16/9', background: '#0b1220', borderRadius: 14, border: '1px solid var(--border)', boxShadow: '0 24px 64px -22px rgba(20,33,61,0.5)' }}>
        {
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video
            ref={videoRef}
            src={asset.url}
            crossOrigin="anonymous"
            onClick={togglePlay}
            onLoadedMetadata={(e) => onLoadedMetadata(e.currentTarget.duration)}
            onTimeUpdate={(e) => handleTime(e.currentTarget.currentTime)}
            onPlay={() => setPlaying(true)}
            onPause={() => { setPlaying(false); previewUntil.current = null }}
            className="w-full h-full object-contain cursor-pointer"
          />
        }
      </div>

      {/* Transport + capture controls */}
      <div className="w-full flex items-center gap-2 mt-3">
        <CtrlBtn onClick={togglePlay} label={playing ? t('studio.vmPause') : t('studio.vmPlay')}>
          {playing
            ? <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h3v14H7zM14 5h3v14h-3z" /></svg>
            : <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg>}
        </CtrlBtn>
        {mode === 'clip' && (
          <button onClick={previewRange} disabled={!range} className="btn btn-ghost btn-sm disabled:opacity-50">{t('studio.vmPreviewRange')}</button>
        )}
        <span className="font-mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{fmt(sourceTime)} / {fmt(dur)}</span>
        <div className="flex-1" />
        {mode === 'frames' && (
          <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>{t('studio.ndHintStandard')}</span>
        )}
        {mode === 'clip' && (
          <>
            <button onClick={setStart} disabled={dur <= 0} className="btn btn-ghost btn-sm">{t('studio.vmSetStart')}</button>
            <button onClick={setEnd} disabled={dur <= 0} className="btn btn-ghost btn-sm">{t('studio.vmSetEnd')}</button>
            {range && (
              <span className="font-mono shrink-0" style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 7, color: 'var(--primary-ink)', background: 'var(--primary-soft)' }}>
                {t('studio.vmRangeDuration', { dur: fmtT(range.out - range.in) })}
              </span>
            )}
          </>
        )}
        <button
          onClick={onCapture}
          disabled={(mode === 'clip' ? !range : dur <= 0) || capturing}
          className="btn btn-primary btn-sm"
        >
          {capturing ? t('studio.vmCapturing') : mode === 'frames' ? t('studio.captureFrame') : t('studio.vmCaptureAsStep')}
        </button>
      </div>

      {/* Scrubber strip: existing-step bars, pending range with handles, playhead */}
      <div
        ref={stripRef}
        onPointerDown={onStripPointerDown}
        title={mode === 'frames' ? t('studio.sourceScrubHelp') : t('studio.vmCaptureHelp')}
        className="relative w-full mt-2"
        style={{ height: mode === 'frames' ? 40 : 56, borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--border)', cursor: dur > 0 ? 'pointer' : 'default', touchAction: 'none' }}
      >
        {mode === 'clip' && stepBars.map(({ s, i }) => {
          const sIn = s.clip?.in ?? 0
          const sOut = s.clip?.out ?? sIn
          return (
            <button
              key={s.id}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); onSelectStep(i) }}
              title={`${i + 1} · ${s.title || t('studio.stepN', { n: i + 1 })}`}
              className="absolute"
              style={{ top: 5, height: 6, borderRadius: 3, left: `${(sIn / safeDur) * 100}%`, width: `${(Math.max(sOut - sIn, 0.05) / safeDur) * 100}%`, background: 'var(--text-dim)', opacity: 0.35 }}
              onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.7' }}
              onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.35' }}
            />
          )
        })}
        {mode === 'clip' && range && (
          <>
            <div
              className="absolute pointer-events-none"
              style={{ top: 15, bottom: 5, left: `${(range.in / safeDur) * 100}%`, width: `${(Math.max(range.out - range.in, 0.05) / safeDur) * 100}%`, borderRadius: 6, background: 'var(--primary-soft)', borderLeft: '1.5px solid var(--primary)', borderRight: '1.5px solid var(--primary)' }}
            />
            <span
              onPointerDown={(e) => startHandleDrag(e, 'in')}
              title={t('studio.vmSetStart')}
              className="absolute z-10"
              style={{ left: `${(range.in / safeDur) * 100}%`, top: 21, transform: 'translateX(-50%)', width: 7, height: 24, borderRadius: 4, background: 'var(--primary)', cursor: 'ew-resize', touchAction: 'none' }}
            />
            <span
              onPointerDown={(e) => startHandleDrag(e, 'out')}
              title={t('studio.vmSetEnd')}
              className="absolute z-10"
              style={{ left: `${(range.out / safeDur) * 100}%`, top: 21, transform: 'translateX(-50%)', width: 7, height: 24, borderRadius: 4, background: 'var(--primary)', cursor: 'ew-resize', touchAction: 'none' }}
            />
          </>
        )}
        {dur > 0 && (
          <div className="absolute pointer-events-none" style={{ left: `${(clamp(sourceTime, 0, safeDur) / safeDur) * 100}%`, top: 0, bottom: 0, width: 2, marginLeft: -1, background: 'var(--primary)' }}>
            <span className="absolute" style={{ top: -1, left: '50%', transform: 'translateX(-50%)', width: 9, height: 9, borderRadius: 3, background: 'var(--primary)' }} />
          </div>
        )}
      </div>
    </div>
  )
}

function CtrlBtn({ onClick, label, children }: { onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid place-items-center shrink-0"
      style={{ width: 34, height: 34, borderRadius: 9, border: '1px solid var(--border)', background: 'var(--panel)', color: 'var(--text)' }}
      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface-hover)' }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--panel)' }}
    >
      {children}
    </button>
  )
}
