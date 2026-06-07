'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { startScreenRecording, isScreenRecordingSupported, type ScreenRecording } from '@/lib/studio/capture'

// Records the screen in-browser (no extension) and hands the resulting WebM blob
// to the parent for frame extraction.
export default function ScreenRecorder({ onRecorded }: { onRecorded: (blob: Blob) => void }) {
  const { t } = useTranslation()
  const [supported, setSupported] = useState(true)
  const [recording, setRecording] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const recRef = useRef<ScreenRecording | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    setSupported(isScreenRecordingSupported())
  }, [])

  const start = useCallback(async () => {
    setError(null)
    try {
      const rec = await startScreenRecording()
      recRef.current = rec
      setRecording(true)
      setElapsed(0)
      timerRef.current = setInterval(() => setElapsed((e) => e + 1), 1000)
      // If the user stops sharing via the browser UI, finalize automatically.
      rec.stream.getVideoTracks()[0].addEventListener('ended', () => {
        void finish()
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start recording.')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const finish = useCallback(async () => {
    if (!recRef.current) return
    if (timerRef.current) clearInterval(timerRef.current)
    const blob = await recRef.current.stop()
    recRef.current = null
    setRecording(false)
    onRecorded(blob)
  }, [onRecorded])

  if (!supported) {
    return (
      <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
        {t('studio.recordUnsupported')}
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center gap-3">
      {!recording ? (
        <button
          onClick={start}
          className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white"
          style={{ background: '#FA7A05' }}
        >
          ● {t('studio.startRecording')}
        </button>
      ) : (
        <button
          onClick={finish}
          className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white flex items-center gap-2"
          style={{ background: '#dc2626' }}
        >
          <span className="w-2 h-2 rounded-sm bg-white" />
          {t('studio.stopRecording')} ({formatTime(elapsed)})
        </button>
      )}
      {error && <p className="text-xs" style={{ color: '#dc2626' }}>{error}</p>}
    </div>
  )
}

function formatTime(s: number): string {
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${m}:${sec.toString().padStart(2, '0')}`
}
