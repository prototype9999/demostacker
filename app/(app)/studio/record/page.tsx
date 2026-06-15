'use client'

import { useState, useCallback, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import ScreenRecorder from '@/components/studio/capture/ScreenRecorder'
import MediaUploader from '@/components/studio/capture/MediaUploader'
import FrameExtractor from '@/components/studio/capture/FrameExtractor'
import { createDemo, replaceSteps, errorMessage } from '@/lib/studio/demo-service'
import { uploadScreenshot } from '@/lib/studio/storage'
import type { DraftFrame, DemoStep } from '@/lib/studio/types'

export default function RecordPage() {
  const { t } = useTranslation()
  const router = useRouter()
  const { user, online } = useStudioAuth()
  const { canCreate, loading: orgLoading } = useOrg()

  // Creating demos is a creator/admin capability; redirect viewers away.
  useEffect(() => {
    if (!orgLoading && !canCreate) router.replace('/studio/content')
  }, [orgLoading, canCreate, router])

  const [videoBlob, setVideoBlob] = useState<Blob | null>(null)
  const [frames, setFrames] = useState<DraftFrame[]>([])
  const [creating, setCreating] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState<string | null>(null)

  const addFrames = useCallback((incoming: DraftFrame[]) => {
    setFrames((prev) => [...prev, ...incoming])
  }, [])

  const removeFrame = useCallback((id: string) => {
    setFrames((prev) => {
      const target = prev.find((f) => f.id === id)
      if (target) URL.revokeObjectURL(target.objectUrl)
      return prev.filter((f) => f.id !== id)
    })
  }, [])

  const move = useCallback((id: string, delta: number) => {
    setFrames((prev) => {
      const i = prev.findIndex((f) => f.id === id)
      const j = i + delta
      if (i < 0 || j < 0 || j >= prev.length) return prev
      const next = [...prev]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  }, [])

  const createDemoFromFrames = useCallback(async () => {
    if (!supabase || !user) {
      setError(t('studio.needAccount'))
      return
    }
    if (frames.length === 0) return
    setCreating(true)
    setError(null)
    try {
      const demo = await createDemo(supabase, user, t('studio.untitled'))
      const steps: DemoStep[] = []
      for (let i = 0; i < frames.length; i++) {
        const f = frames[i]
        setProgress(t('studio.uploadingStep', { current: i + 1, total: frames.length }))
        const stepId = crypto.randomUUID()
        const imageUrl = await uploadScreenshot(supabase, user, demo.id, stepId, f.blob)
        steps.push({
          id: stepId,
          position: i,
          image_url: imageUrl,
          image_width: f.width,
          image_height: f.height,
          hotspots: [],
        })
      }
      await replaceSteps(supabase, demo.id, steps)
      router.push(`/studio/edit?id=${demo.id}`)
    } catch (err) {
      setError(errorMessage(err, 'Failed to create demo.'))
      setCreating(false)
    }
  }, [frames, user, router, t])

  return (
    <div className="p-6 max-w-4xl mx-auto" style={{ color: 'var(--text)' }}>
      <h1 className="text-2xl font-bold mb-1">{t('studio.recordTitle')}</h1>
      <p className="text-sm mb-6" style={{ color: 'var(--text-muted)' }}>
        {t('studio.recordDesc')}
      </p>

      {!online && (
        <div
          className="mb-6 p-4 rounded-lg text-sm"
          style={{ background: 'rgba(244,123,32,0.08)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
        >
          {t('studio.offlineNotice')}
        </div>
      )}

      {/* Source selection */}
      {!videoBlob && (
        <div
          className="rounded-xl p-6 mb-6 flex flex-col sm:flex-row items-center justify-center gap-6"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <ScreenRecorder onRecorded={setVideoBlob} />
          <span className="text-xs uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
            {t('studio.or')}
          </span>
          <MediaUploader onVideo={setVideoBlob} onImages={addFrames} />
        </div>
      )}

      {!videoBlob && (
        <p className="text-xs text-center -mt-3 mb-6" style={{ color: 'var(--text-muted)' }}>
          {t('studio.recordRecommend')}
        </p>
      )}

      {/* Frame extraction from a video */}
      {videoBlob && (
        <div
          className="rounded-xl p-4 mb-6"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">{t('studio.extractStep')}</h2>
            <button
              onClick={() => setVideoBlob(null)}
              className="text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              {t('studio.useDifferentSource')}
            </button>
          </div>
          <FrameExtractor videoBlob={videoBlob} onFrames={addFrames} />
        </div>
      )}

      {/* Captured frames tray */}
      {frames.length > 0 && (
        <div
          className="rounded-xl p-4 mb-6"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <h2 className="font-semibold mb-3">
            {t('studio.stepsCaptured', { count: frames.length })}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {frames.map((f, i) => (
              <div key={f.id} className="relative rounded-lg overflow-hidden group" style={{ border: '1px solid var(--border)' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.objectUrl} alt={`Frame ${i + 1}`} className="w-full aspect-video object-cover" />
                <span className="absolute top-1 left-1 text-[10px] font-bold text-white px-1.5 rounded" style={{ background: 'rgba(0,0,0,0.6)' }}>
                  {i + 1}
                </span>
                <div className="absolute inset-x-0 bottom-0 flex justify-between items-center px-1 py-0.5 opacity-0 group-hover:opacity-100 transition-opacity" style={{ background: 'rgba(0,0,0,0.6)' }}>
                  <button onClick={() => move(f.id, -1)} className="text-white text-xs px-1" title={t('studio.moveLeft')}>‹</button>
                  <button onClick={() => removeFrame(f.id)} className="text-white text-xs px-1" title={t('studio.delete')}>✕</button>
                  <button onClick={() => move(f.id, 1)} className="text-white text-xs px-1" title={t('studio.moveRight')}>›</button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3 mt-4">
            <button
              onClick={createDemoFromFrames}
              disabled={creating}
              className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
              style={{ background: '#FA7A05' }}
            >
              {creating ? progress || t('common.loading') : t('studio.createDemo')}
            </button>
            {error && <span className="text-xs" style={{ color: '#dc2626' }}>{error}</span>}
          </div>
        </div>
      )}
    </div>
  )
}
