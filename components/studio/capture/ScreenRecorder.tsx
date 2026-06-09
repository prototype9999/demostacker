'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { startScreenRecording, isScreenRecordingSupported, type ScreenRecording } from '@/lib/studio/capture'

const COUNTDOWN_SECONDS = 3

// Records the screen in-browser (no extension) and hands the resulting WebM blob
// to the parent for frame extraction. After the screen is picked it shows a live
// preview framed by a recording border, runs a 3-2-1 countdown, then encodes.
export default function ScreenRecorder({ onRecorded }: { onRecorded: (blob: Blob) => void }) {
  const { t } = useTranslation()
  const [supported, setSupported] = useState(true)
  const [recording, setRecording] = useState(false)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null)
  const [aspectWarn, setAspectWarn] = useState(false)
  const recRef = useRef<ScreenRecording | null>(null)
  const startedRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    setSupported(isScreenRecordingSupported())
  }, [])

  // Clear any pending intervals when the component unmounts.
  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current)
    if (countdownRef.current) clearInterval(countdownRef.current)
  }, [])

  // Bind the captured stream to the live preview <video>.
  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = previewStream
  }, [previewStream])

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
      setPreviewStream(null)
      setAspectWarn(false)
      return
    }
    const blob = await rec.stop()
    recRef.current = null
    startedRef.current = false
    setRecording(false)
    setPreviewStream(null)
    setAspectWarn(false)
    onRecorded(blob)
  }, [onRecorded])

  const start = useCallback(async () => {
    setError(null)
    setAspectWarn(false)
    try {
      const rec = await startScreenRecording()
      recRef.current = rec
      startedRef.current = false
      setPreviewStream(rec.stream)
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

  // Flag captures that clearly aren't widescreen so the user can re-pick.
  const onPreviewMeta = useCallback(() => {
    const v = videoRef.current
    if (!v || !v.videoWidth || !v.videoHeight) return
    const ratio = v.videoWidth / v.videoHeight
    setAspectWarn(ratio < 1.6 || ratio > 2.0)
  }, [])

  if (!supported) {
    return (
      <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
        {t('studio.recordUnsupported')}
      </div>
    )
  }

  const active = previewStream !== null
  const counting = countdown !== null

  return (
    <div className="flex flex-col items-center gap-3">
      {active ? (
        <>
          <div
            className="relative w-full max-w-[340px] rounded-lg overflow-hidden"
            style={{ border: '3px solid #dc2626', animation: 'studio-rec-pulse 1.8s ease-in-out infinite' }}
          >
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              onLoadedMetadata={onPreviewMeta}
              className="block w-full aspect-video object-contain"
              style={{ background: '#000' }}
            />
            <span
              className="absolute top-1.5 left-1.5 flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold text-white"
              style={{ background: 'rgba(220,38,38,0.9)' }}
            >
              <span className="w-2 h-2 rounded-full bg-white" style={{ animation: 'studio-rec-blink 1.2s step-start infinite' }} />
              {t('studio.recordingThis')}
            </span>
            {counting && countdown! > 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ background: 'rgba(0,0,0,0.55)' }}>
                <span className="text-xs font-semibold mb-1" style={{ color: 'rgba(255,255,255,0.85)' }}>
                  {t('studio.getReady')}
                </span>
                <span key={countdown} className="font-extrabold text-white" style={{ fontSize: 72, lineHeight: 1, animation: 'studio-count-pop 1s ease-out' }}>
                  {countdown}
                </span>
              </div>
            )}
          </div>

          {aspectWarn && (
            <p className="text-xs text-center max-w-[340px]" style={{ color: '#d97706' }}>
              {t('studio.aspectWarning')}
            </p>
          )}

          {recording && (
            <button
              onClick={finish}
              className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white flex items-center gap-2"
              style={{ background: '#dc2626' }}
            >
              <span className="w-2 h-2 rounded-sm bg-white" />
              {t('studio.stopRecording')} ({formatTime(elapsed)})
            </button>
          )}
        </>
      ) : (
        <button
          onClick={start}
          className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white"
          style={{ background: '#FA7A05' }}
        >
          ● {t('studio.startRecording')}
        </button>
      )}
      {error && <p className="text-xs" style={{ color: '#dc2626' }}>{error}</p>}

      <style jsx>{`
        @keyframes studio-rec-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.5); }
          50% { box-shadow: 0 0 0 5px rgba(220, 38, 38, 0); }
        }
        @keyframes studio-rec-blink {
          0%, 50% { opacity: 1; }
          51%, 100% { opacity: 0.25; }
        }
        @keyframes studio-count-pop {
          0% { transform: scale(0.6); opacity: 0.2; }
          30% { transform: scale(1); opacity: 1; }
          100% { transform: scale(0.9); opacity: 0.85; }
        }
      `}</style>
    </div>
  )
}

function formatTime(s: number): string {
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${m}:${sec.toString().padStart(2, '0')}`
}
