'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HubSnapshot } from '@/lib/studio/hub-types'
import { flattenItems } from '@/lib/studio/hub-types'
import type { ReplayMarker, ReplayPoint, VisitReplay } from '@/lib/studio/share-types'
import { formatClock } from '@/lib/studio/analytics-service'

const SPEEDS = [1, 2, 4]

/** Linear-interpolate the cursor position (0..1) at time `t`. */
function cursorAt(points: ReplayPoint[], t: number): ReplayPoint | null {
  if (points.length === 0) return null
  if (t <= points[0].t) return points[0]
  if (t >= points[points.length - 1].t) return points[points.length - 1]
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    if (t >= a.t && t <= b.t) {
      const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t)
      return { t, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
    }
  }
  return points[points.length - 1]
}

/** Scroll fraction (0..1) at time `t` (step function — last value wins). */
function scrollAt(points: ReplayPoint[], t: number): number {
  let v = 0
  for (const p of points) {
    if (p.t > t) break
    v = p.y
  }
  return v
}

const MARKER_COLOR: Record<ReplayMarker['kind'], string> = {
  open: 'var(--green)',
  item: 'var(--teal)',
  download: 'var(--coral)',
  cta: 'var(--primary)',
  lead: 'var(--coral)',
  complete: 'var(--text-dim)',
}

/**
 * Reconstructed session replay: a scrubbable, video-like playback of one visit
 * built from the captured cursor/scroll/click stream plus the item timeline.
 * No pixels were recorded — the stage re-creates the hub scenes from the frozen
 * snapshot and animates a synthetic cursor over them.
 */
export default function ReplayPlayer({
  replay,
  snapshot,
  shareTitle,
}: {
  replay: VisitReplay
  snapshot: HubSnapshot | null
  shareTitle: string
}) {
  const { t } = useTranslation()
  const [head, setHead] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const draggingRef = useRef(false)

  const duration = replay.durationMs
  const homeItems = useMemo(() => (snapshot ? flattenItems(snapshot.content).slice(0, 6) : []), [snapshot])

  // Playback clock.
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = (now - last) * speed
      last = now
      setHead((h) => {
        const nh = h + dt
        if (nh >= duration) {
          setPlaying(false)
          return duration
        }
        return nh
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, duration])

  const togglePlay = () => {
    if (!playing && head >= duration) setHead(0)
    setPlaying((p) => !p)
  }

  // Scrub via pointer on the track.
  const seekFromEvent = (clientX: number, track: HTMLElement) => {
    const r = track.getBoundingClientRect()
    const f = Math.max(0, Math.min(1, (clientX - r.left) / r.width))
    setHead(f * duration)
  }
  const onTrackDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true
    setPlaying(false)
    e.currentTarget.setPointerCapture(e.pointerId)
    seekFromEvent(e.clientX, e.currentTarget)
  }
  const onTrackMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingRef.current) seekFromEvent(e.clientX, e.currentTarget)
  }
  const onTrackUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false
    try { e.currentTarget.releasePointerCapture(e.pointerId) } catch {}
  }

  const scene = useMemo(() => {
    let s = replay.scenes[0]
    for (const sc of replay.scenes) {
      if (sc.fromMs <= head) s = sc
      else break
    }
    return s
  }, [replay.scenes, head])

  const cursor = replay.hasCursor ? cursorAt(replay.cursor, head) : null
  const scroll = scrollAt(replay.scroll, head)
  const activeClicks = replay.clicks.filter((c) => head - c.t >= 0 && head - c.t < 450)

  const markerLabel = (m: ReplayMarker): string => {
    if (m.kind === 'item') return m.label || t('share.replayMarkItem')
    if (m.kind === 'download') return t('share.tlDownloaded', { title: m.label || t('share.genericContent') })
    if (m.kind === 'open') return t('share.replayMarkOpen')
    if (m.kind === 'complete') return t('share.tlCompleted')
    if (m.kind === 'cta') return t('share.replayMarkCta')
    return t('share.tlLeadCapture')
  }

  const isVideo = scene?.kind === 'video' || scene?.kind === 'embed'

  return (
    <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', boxShadow: 'var(--sh-sm)', overflow: 'hidden' }}>
      {/* Stage */}
      <div
        ref={stageRef}
        style={{
          position: 'relative', width: '100%', aspectRatio: String(replay.aspect || 1.6),
          background: 'var(--panel-2)', overflow: 'hidden',
        }}
      >
        {/* Faux chrome */}
        <div className="fx ac" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 34, display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', background: 'var(--panel)', borderBottom: '1px solid var(--border)', zIndex: 3 }}>
          <span style={{ width: 9, height: 9, borderRadius: 999, background: 'var(--rose)', opacity: 0.5 }} />
          <span style={{ width: 9, height: 9, borderRadius: 999, background: 'var(--primary)', opacity: 0.5 }} />
          <span style={{ width: 9, height: 9, borderRadius: 999, background: 'var(--green)', opacity: 0.5 }} />
          <span className="mono truncate" style={{ marginLeft: 8, fontSize: 11, color: 'var(--text-dim)' }}>
            {scene?.title || shareTitle}
          </span>
        </div>

        {/* Scene content (parallax-shifted by recorded scroll) */}
        <div style={{ position: 'absolute', inset: '34px 0 0 0', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', inset: 0, transform: `translateY(${-scroll * 44}px)`, transition: 'transform 0.12s linear', padding: 16 }}>
            {scene && scene.itemId ? (
              <div style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="fx ac gap8" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <b className="truncate" style={{ fontSize: 15 }}>{scene.title}</b>
                  {scene.topic && <span style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>· {scene.topic}</span>}
                </div>
                <div style={{ position: 'relative', flex: 1, borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border)', background: scene.thumbnailUrl ? '#000' : 'repeating-linear-gradient(135deg, var(--surface-hover) 0 10px, var(--input-bg) 10px 20px)', display: 'grid', placeItems: 'center' }}>
                  {scene.thumbnailUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={scene.thumbnailUrl} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                  )}
                  {isVideo && (
                    <span style={{ position: 'relative', width: 54, height: 54, borderRadius: 999, display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,0.92)', color: 'var(--primary)', boxShadow: 'var(--sh-md)' }}>
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg>
                    </span>
                  )}
                </div>
                {scene.maxPct > 0 && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4, color: 'var(--text-muted)' }}>
                      <span>{t('share.replayWatched')}</span>
                      <span className="mono">{scene.maxPct}%</span>
                    </div>
                    <div style={{ height: 8, borderRadius: 9, background: 'var(--surface-hover)', overflow: 'hidden' }}>
                      <span style={{ display: 'block', height: '100%', width: `${scene.maxPct}%`, borderRadius: 9, background: 'linear-gradient(90deg, var(--primary), var(--primary-strong))' }} />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Home scene: hub name + item grid */
              <div style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <b style={{ fontSize: 16, letterSpacing: '-0.02em' }}>{snapshot?.name || shareTitle}</b>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, flex: 1 }}>
                  {homeItems.map((it) => (
                    <div key={it.id} style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border)', background: it.thumbnail_url ? '#000' : 'repeating-linear-gradient(135deg, var(--surface-hover) 0 10px, var(--input-bg) 10px 20px)', position: 'relative', minHeight: 0 }}>
                      {it.thumbnail_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={it.thumbnail_url} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                      )}
                      <span style={{ position: 'absolute', left: 6, bottom: 6, right: 6, fontSize: 10, fontWeight: 700, color: '#fff', textShadow: '0 1px 3px rgba(0,0,0,0.7)' }} className="truncate">{it.title}</span>
                    </div>
                  ))}
                  {homeItems.length === 0 && <div style={{ gridColumn: '1 / -1', display: 'grid', placeItems: 'center', color: 'var(--text-dim)', fontSize: 13 }}>{shareTitle}</div>}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Click ripples */}
        {activeClicks.map((c, i) => {
          const age = (head - c.t) / 450
          return (
            <span key={i} style={{ position: 'absolute', left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: 34, height: 34, marginLeft: -17, marginTop: -17, borderRadius: 999, border: '2px solid var(--primary)', transform: `scale(${0.4 + age})`, opacity: 1 - age, zIndex: 4, pointerEvents: 'none' }} />
          )
        })}

        {/* Synthetic cursor */}
        {cursor && (
          <svg width="22" height="22" viewBox="0 0 24 24" style={{ position: 'absolute', left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%`, zIndex: 5, pointerEvents: 'none', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.4))', transition: playing ? 'left 0.05s linear, top 0.05s linear' : undefined }}>
            <path d="M5 3l15 9-6.5 1.5L10 20 5 3Z" fill="#14213D" stroke="#fff" strokeWidth="1.4" />
          </svg>
        )}

        {!replay.hasCursor && (
          <div style={{ position: 'absolute', right: 10, top: 40, fontSize: 10.5, fontWeight: 700, color: 'var(--text-dim)', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 999, padding: '3px 9px', zIndex: 6 }}>
            {t('share.replayNoCursor')}
          </div>
        )}
      </div>

      {/* Transport */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 14px' }}>
        <button
          onClick={togglePlay}
          aria-label={playing ? t('share.replayPause') : t('share.replayPlay')}
          style={{ width: 34, height: 34, borderRadius: 999, flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--primary)', color: '#fff', border: 'none', cursor: 'pointer', boxShadow: 'var(--sh-primary)' }}
        >
          {playing ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg>
          )}
        </button>

        {/* Scrubber */}
        <div
          onPointerDown={onTrackDown}
          onPointerMove={onTrackMove}
          onPointerUp={onTrackUp}
          style={{ position: 'relative', flex: 1, height: 22, display: 'flex', alignItems: 'center', cursor: 'pointer', touchAction: 'none' }}
        >
          <div style={{ position: 'relative', width: '100%', height: 6, borderRadius: 9, background: 'var(--surface-hover)' }}>
            <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${(head / duration) * 100}%`, borderRadius: 9, background: 'var(--primary)' }} />
            {replay.markers.map((m, i) => (
              <span
                key={i}
                title={markerLabel(m)}
                style={{ position: 'absolute', top: '50%', left: `${(m.t / duration) * 100}%`, width: 8, height: 8, marginLeft: -4, marginTop: -4, borderRadius: 999, background: MARKER_COLOR[m.kind], border: '1.5px solid var(--panel)' }}
              />
            ))}
            <span style={{ position: 'absolute', top: '50%', left: `${(head / duration) * 100}%`, width: 13, height: 13, marginLeft: -6.5, marginTop: -6.5, borderRadius: 999, background: '#fff', border: '2px solid var(--primary)', boxShadow: 'var(--sh-sm)' }} />
          </div>
        </div>

        <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', flexShrink: 0 }}>
          {formatClock(head)} / {formatClock(duration)}
        </span>
        <button
          onClick={() => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])}
          style={{ fontSize: 12, fontWeight: 700, padding: '6px 10px', borderRadius: 'var(--r-sm)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', flexShrink: 0 }}
        >
          {speed}×
        </button>
      </div>
    </div>
  )
}
