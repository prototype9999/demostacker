'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { startScreenRecording, isScreenRecordingSupported, type ScreenRecording } from '@/lib/studio/capture'

const COUNTDOWN_SECONDS = 3

// Records the screen in-browser (no extension) and hands the resulting WebM blob
// to the parent for frame extraction. A short countdown runs after the screen is
// picked, before encoding actually begins.
export default function ScreenRecorder({ onRecorded }: { onRecorded: (blob: Blob) => void }) {
  const { t } = useTranslation()
  const [supported, setSupported] = useState(true)
  const [recording, setRecording] = useState(false)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const recRef = useRef<ScreenRecording | null>(null)
  const startedRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    setSupported(isScreenRecordingSupported())
  }, [])

  // Clear any pending intervals when the component unmounts.
  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current)
    if (countdownRef.current) clearInterval(countdownRef.current)
  }, [])

  // Once acquired, begin encoding and start the elapsed timer.
  const beginRecording = useCallback(() => {
    const rec = recRef.current
    if (!rec) return
    rec.start()
    startedRef.current = true
    setRecording(true)
    setElapsed(0)
    if (!timerRef.current) {
      timerRef.current = setInterval(() => setElapsed((e) => e + 1), 1000)
    }
  }, [])

  // When the countdown reaches 0, start recording for real.
  useEffect(() => {
    if (countdown !== 0) return
    if (countdownRef.current) {
      clearInterval(countdownRef.current)
      countdownRef.current = null
    }
    beginRecording()
    setCountdown(null)
  }, [countdown, beginRecording])

  const finish = useCallback(async () => {
    if (countdownRef.current) {
      clearInterval(countdownRef.current)
      countdownRef.current = null
    }
    setCountdown(null)
    const rec = recRef.current
    if (!rec) return
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    // Cancelled during the countdown — release the screen, produce nothing.
    if (!startedRef.current) {
      rec.stream.getTracks().forEach((tk) => tk.stop())
      recRef.current = null
      setRecording(false)
      return
    }
    const blob = await rec.stop()
    recRef.current = null
    startedRef.current = false
    setRecording(false)
    onRecorded(blob)
  }, [onRecorded])

  const start = useCallback(async () => {
    setError(null)
    try {
      const rec = await startScreenRecording()
      recRef.current = rec
      startedRef.current = false
      // If the user stops sharing via the browser UI, finalize automatically.
      rec.stream.getVideoTracks()[0].addEventListener('ended', () => {
        void finish()
      })
      // Run the countdown; beginRecording() fires when it hits 0.
      setCountdown(COUNTDOWN_SECONDS)
      countdownRef.current = setInterval(() => {
        setCountdown((c) => (c === null ? null : c - 1))
      }, 1000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start recording.')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!supported) {
    return (
      <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
        {t('studio.recordUnsupported')}
      </div>
    )
  }

  const counting = countdown !== null

  return (
    <>
      <div className="flex flex-col items-center gap-3">
        {recording ? (
          <button
            onClick={finish}
            className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white flex items-center gap-2"
            style={{ background: '#dc2626' }}
          >
            <span className="w-2 h-2 rounded-sm bg-white" />
            {t('studio.stopRecording')} ({formatTime(elapsed)})
          </button>
        ) : (
          <button
            onClick={start}
            disabled={counting}
            className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
            style={{ background: '#FA7A05' }}
          >
            ● {t('studio.startRecording')}
          </button>
        )}
        {error && <p className="text-xs" style={{ color: '#dc2626' }}>{error}</p>}
      </div>

      {counting && countdown! > 0 && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.7)' }}
        >
          <span className="text-sm font-semibold tracking-wide mb-4" style={{ color: 'rgba(255,255,255,0.8)' }}>
            {t('studio.getReady')}
          </span>
          <span
            key={countdown}
            className="font-extrabold text-white"
            style={{ fontSize: 140, lineHeight: 1, animation: 'studio-count-pop 1s ease-out' }}
          >
            {countdown}
          </span>
          <style jsx>{`
            @keyframes studio-count-pop {
              0% { transform: scale(0.6); opacity: 0.2; }
              30% { transform: scale(1); opacity: 1; }
              100% { transform: scale(0.9); opacity: 0.85; }
            }
          `}</style>
        </div>
      )}
    </>
  )
}

function formatTime(s: number): string {
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${m}:${sec.toString().padStart(2, '0')}`
}
