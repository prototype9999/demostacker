'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { extractFrameAt, autoSampleFrames } from '@/lib/studio/frame-extraction'
import type { DraftFrame } from '@/lib/studio/types'

// Scrub a recorded/uploaded video and capture screenshots — manually at the
// current playhead, or automatically via scene-change sampling.
export default function FrameExtractor({
  videoBlob,
  onFrames,
}: {
  videoBlob: Blob
  onFrames: (frames: DraftFrame[]) => void
}) {
  const { t } = useTranslation()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [url, setUrl] = useState<string>('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const u = URL.createObjectURL(videoBlob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [videoBlob])

  const captureCurrent = useCallback(async () => {
    const v = videoRef.current
    if (!v) return
    setBusy(true)
    try {
      const frame = await extractFrameAt(videoBlob, v.currentTime)
      onFrames([frame])
    } finally {
      setBusy(false)
    }
  }, [videoBlob, onFrames])

  const autoDetect = useCallback(async () => {
    setBusy(true)
    try {
      const frames = await autoSampleFrames(videoBlob)
      onFrames(frames)
    } finally {
      setBusy(false)
    }
  }, [videoBlob, onFrames])

  return (
    <div className="flex flex-col gap-3">
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        ref={videoRef}
        src={url}
        controls
        className="w-full rounded-lg max-h-[42vh] bg-black"
      />
      <div className="flex items-center gap-3 flex-wrap">
        <button
          onClick={captureCurrent}
          disabled={busy}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
          style={{ background: '#FA7A05' }}
        >
          📸 {t('studio.captureFrame')}
        </button>
        <button
          onClick={autoDetect}
          disabled={busy}
          className="px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50"
          style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
        >
          ✨ {t('studio.autoDetect')}
        </button>
        {busy && <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.processing')}</span>}
      </div>
      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.captureHint')}</p>
    </div>
  )
}
