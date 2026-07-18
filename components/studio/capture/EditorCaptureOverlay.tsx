'use client'

import { useState, useCallback } from 'react'
import type { User } from '@supabase/supabase-js'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { framesToSteps } from '@/lib/studio/storage'
import { createLibraryAssetFromBlob } from '@/lib/studio/asset-service'
import { errorMessage } from '@/lib/studio/demo-service'
import { Icons } from '@/components/studio/content/icons'
import ScreenRecorder from './ScreenRecorder'
import MediaUploader from './MediaUploader'
import type { Demo, DemoStep, DemoAsset, DraftFrame } from '@/lib/studio/types'

// Chrome Web Store listing for the DemoStacker capture extension.
// Mirrors the constant in the New Demo page.
const EXTENSION_STORE_URL =
  'https://chromewebstore.google.com/detail/demostacker/bljibpedoicepdpnenkmnhpffpffmjmj'

/**
 * In-editor capture landing. Capture now happens inside the editor (the New Demo
 * page only picks a style and creates the demo), so this overlay sits on top of
 * the real, empty editor — its toolbar shows through behind the scrim — and hosts
 * the record / upload step per mode:
 *   - standard → upload screenshots as steps, or record/upload a video that
 *                becomes a demo SOURCE — frame capture + auto-detect happen in
 *                the editor's source panel (same model as Video Mix)
 *   - video    → record/upload a source recording; it becomes a demo asset and the
 *                editor cuts steps from it (detection lives in the editor now)
 *   - sandbox  → extension-only (the browser extension serialises pages)
 *
 * Captured steps are handed up via `onCaptured`; a Video Mix source is handed up via
 * `onAssetCaptured`. `onAbandon` backs out (the editor deletes the demo if empty).
 */
export default function EditorCaptureOverlay({
  demo,
  user,
  startPosition,
  onCaptured,
  onAssetCaptured,
  onAbandon,
}: {
  demo: Demo
  user: User
  startPosition: number
  onCaptured: (steps: DemoStep[]) => void
  onAssetCaptured?: (asset: DemoAsset) => void
  onAbandon: () => void
}) {
  const { t } = useTranslation()
  const mode = demo.demo_type
  const isSandbox = mode === 'sandbox'
  const isVideo = mode === 'video'

  const [videoBlob, setVideoBlob] = useState<Blob | null>(null)
  const [frames, setFrames] = useState<DraftFrame[]>([])
  const [creating, setCreating] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState<string | null>(null)

  const modeName =
    mode === 'standard' ? t('studio.ndStandard')
      : mode === 'video' ? t('studio.ndVideo')
      : t('studio.ndSandbox')
  const helper =
    mode === 'standard' ? t('studio.ndHelperStandard')
      : mode === 'video' ? t('studio.ndHelperVideo')
      : t('studio.ndHelperSandbox')
  const hint =
    mode === 'standard' ? t('studio.ndHintStandard')
      : mode === 'video' ? t('studio.ndHintVideo')
      : t('studio.ndHintSandbox')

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

  const finish = useCallback(async () => {
    if (!supabase || !user) {
      setError(t('studio.needAccount'))
      return
    }
    if (frames.length === 0) return
    setCreating(true)
    setError(null)
    try {
      const steps = await framesToSteps(supabase, user, demo.id, frames, {
        mode,
        videoBlob,
        startPosition,
        onVideoUpload: () => setProgress(t('studio.uploadingVideo')),
        onStepUpload: (current, total) => setProgress(t('studio.uploadingStep', { current, total })),
      })
      onCaptured(steps)
    } catch (err) {
      setError(errorMessage(err, 'Failed to add steps.'))
      setCreating(false)
    }
  }, [frames, user, demo.id, mode, videoBlob, startPosition, onCaptured, t])

  // Video Mix: save the recording into the user's Library (tagged with this demo)
  // and hand the resulting asset up as the demo's source. No frame extraction here
  // — step detection happens in the editor. The demo references the same library
  // URL, so the source survives even if the demo is later deleted.
  const finishAsset = useCallback(async () => {
    if (!supabase || !user || !videoBlob) {
      setError(t('studio.needAccount'))
      return
    }
    setCreating(true)
    setError(null)
    try {
      setProgress(t('studio.uploadingVideo'))
      const ext = videoBlob.type.includes('mp4') ? 'mp4' : 'webm'
      const baseName = demo.title?.trim() || t('studio.untitled')
      const lib = await createLibraryAssetFromBlob(supabase, user, videoBlob, {
        name: `${baseName}.${ext}`,
        kind: 'video',
        tags: demo.title?.trim() ? [demo.title.trim()] : [],
      })
      const asset: DemoAsset = {
        id: lib.id,
        url: lib.url,
        duration: lib.duration ?? 0,
        width: lib.width ?? 0,
        height: lib.height ?? 0,
        createdAt: lib.created_at,
      }
      onAssetCaptured?.(asset)
    } catch (err) {
      setError(errorMessage(err, 'Failed to add source.'))
      setCreating(false)
    }
  }, [user, demo.id, demo.title, videoBlob, onAssetCaptured, t])

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center p-6"
      style={{ background: 'rgba(6,10,18,0.55)', backdropFilter: 'blur(3px)' }}
    >
      {/* Back sits over the editor chrome, top-left */}
      <button
        onClick={onAbandon}
        className="btn btn-ghost absolute"
        style={{ top: 16, left: 16, background: 'var(--panel)', boxShadow: 'var(--sh-sm)' }}
      >
        {t('studio.back')}
      </button>

      <div
        className="w-full overflow-hidden"
        style={{ maxWidth: 540, background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--r-xl)', boxShadow: 'var(--sh-lg)' }}
      >
        <div className="p-7">
          <span className="grid place-items-center" style={{ width: 42, height: 42, borderRadius: 12, background: 'var(--primary-soft)', color: 'var(--primary-ink)' }}>
            <Icons.cursor size={22} />
          </span>
          <h2 style={{ margin: '16px 0 6px', fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em' }}>
            {t('studio.ndCapturePopupTitle', { mode: modeName })}
          </h2>
          <p style={{ margin: '0 0 20px', fontSize: 14, lineHeight: 1.5, color: 'var(--text-muted)' }}>{helper}</p>

          {/* Video Mix: capture a source recording; the editor cuts steps from it. */}
          {isVideo && (
            <>
              {!videoBlob ? (
                <div className="flex flex-wrap items-center gap-3">
                  <ScreenRecorder onRecorded={setVideoBlob} />
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-dim)' }}>{t('studio.or')}</span>
                  <MediaUploader onVideo={setVideoBlob} onImages={() => { /* video mode ignores image drops */ }} />
                </div>
              ) : (
                <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                  <div className="flex items-center gap-2 mb-3">
                    <Icons.film size={16} />
                    <span className="font-semibold" style={{ fontSize: 13.5 }}>{t('studio.vmSourceReady')}</span>
                    <button onClick={() => setVideoBlob(null)} className="ml-auto" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {t('studio.useDifferentSource')}
                    </button>
                  </div>
                  <p style={{ margin: '0 0 14px', fontSize: 12.5, lineHeight: 1.5, color: 'var(--text-muted)' }}>{t('studio.vmSourceReadyHint')}</p>
                  <div className="flex items-center gap-3">
                    <button onClick={finishAsset} disabled={creating} className="btn btn-primary">
                      {creating ? progress || t('common.loading') : t('studio.vmAddSourceCta')}
                    </button>
                    {error && <span style={{ fontSize: 12, color: 'var(--rose)' }}>{error}</span>}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 mt-4" style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>
                <Icons.check size={14} />
                <span>{hint}</span>
              </div>
            </>
          )}

          {/* Standard: capture screenshots / frames and append them as steps. */}
          {!isSandbox && !isVideo && (
            <>
              {!videoBlob && (
                <div className="flex flex-wrap items-center gap-3">
                  <ScreenRecorder onRecorded={setVideoBlob} />
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-dim)' }}>{t('studio.or')}</span>
                  <MediaUploader onVideo={setVideoBlob} onImages={addFrames} />
                </div>
              )}

              {/* A video becomes a persistent SOURCE (same flow as Video Mix);
                  frame capture + auto-detect live in the editor's source panel. */}
              {videoBlob && (
                <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                  <div className="flex items-center gap-2 mb-3">
                    <Icons.film size={16} />
                    <span className="font-semibold" style={{ fontSize: 13.5 }}>{t('studio.vmSourceReady')}</span>
                    <button onClick={() => setVideoBlob(null)} className="ml-auto" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {t('studio.useDifferentSource')}
                    </button>
                  </div>
                  <p style={{ margin: '0 0 14px', fontSize: 12.5, lineHeight: 1.5, color: 'var(--text-muted)' }}>{t('studio.vmSourceReadyHint')}</p>
                  <div className="flex items-center gap-3">
                    <button onClick={finishAsset} disabled={creating} className="btn btn-primary">
                      {creating ? progress || t('common.loading') : t('studio.vmAddSourceCta')}
                    </button>
                    {error && <span style={{ fontSize: 12, color: 'var(--rose)' }}>{error}</span>}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 mt-4" style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>
                <Icons.check size={14} />
                <span>{hint}</span>
              </div>

              {frames.length > 0 && (
                <div className="rounded-xl p-4 mt-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                  <h3 className="font-semibold mb-3">{t('studio.stepsCaptured', { count: frames.length })}</h3>
                  <div className="grid grid-cols-3 gap-3">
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
                    <button onClick={finish} disabled={creating} className="btn btn-primary">
                      {creating ? progress || t('common.loading') : t('studio.createDemo')}
                    </button>
                    {error && <span style={{ fontSize: 12, color: 'var(--rose)' }}>{error}</span>}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Capture from your browser — primary path for sandbox, secondary otherwise */}
          <div className={isSandbox ? '' : 'mt-5 pt-5'} style={isSandbox ? undefined : { borderTop: '1px solid var(--border)' }}>
            <div className="flex items-center gap-2 mb-2">
              <Icons.download size={15} />
              <span style={{ fontSize: 13, fontWeight: 700 }}>{t('studio.ndCaptureBrowser')}</span>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 12.5, lineHeight: 1.5, color: 'var(--text-muted)' }}>
              {isSandbox ? t('studio.ndSandboxCaptureNote') : t('studio.ndCaptureBrowserNote')}
            </p>
            <a href={EXTENSION_STORE_URL} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
              <Icons.download size={14} /> {t('studio.ndInstallExtension')}
            </a>
            {isSandbox && error && <span className="block mt-3" style={{ fontSize: 12, color: 'var(--rose)' }}>{error}</span>}
          </div>
        </div>
      </div>
    </div>
  )
}
