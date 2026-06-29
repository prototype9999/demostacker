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
import { uploadScreenshot, uploadDemoVideo } from '@/lib/studio/storage'
import { Icons } from '@/components/studio/content/icons'
import type { DraftFrame, DemoStep, DemoType } from '@/lib/studio/types'

// Placeholder Chrome Web Store listing — replaced once the capture extension is
// published (unlisted first).
const EXTENSION_STORE_URL = 'https://chrome.google.com/webstore'

type IconKey = keyof typeof Icons

/** Static description of a capture style, used to render its tile + start panel. */
interface ModeMeta {
  key: DemoType
  icon: IconKey
  badge?: { label: string; tone: 'primary' | 'beta' }
  features: string[] // tile bullets
  capabilities: { icon: IconKey; titleKey: string; bodyKey: string }[]
}

export default function RecordPage() {
  const { t } = useTranslation()
  const router = useRouter()
  const { user, online } = useStudioAuth()
  const { canCreate, loading: orgLoading } = useOrg()

  // Creating demos is a creator/admin capability; redirect viewers away.
  useEffect(() => {
    if (!orgLoading && !canCreate) router.replace('/studio/content')
  }, [orgLoading, canCreate, router])

  const [mode, setMode] = useState<DemoType>('standard')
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

  // Standard + Video Mix both capture screenshots client-side, then create a demo
  // tagged with the chosen type so the editor opens the right surface. (Persisting
  // the source video for true clip playback is a later phase for Video Mix.)
  const createDemoFromFrames = useCallback(async () => {
    if (!supabase || !user) {
      setError(t('studio.needAccount'))
      return
    }
    if (frames.length === 0) return
    setCreating(true)
    setError(null)
    try {
      const demo = await createDemo(supabase, user, t('studio.untitled'), mode)

      // Video Mix: persist the source recording so steps can play as real clips
      // (each step references a trimmed range of it). Stills-only sources (image
      // uploads) skip this and stay frozen frames.
      let videoUrl: string | null = null
      if (mode === 'video' && videoBlob) {
        setProgress(t('studio.uploadingVideo'))
        videoUrl = await uploadDemoVideo(supabase, user, demo.id, videoBlob)
      }

      const steps: DemoStep[] = []
      for (let i = 0; i < frames.length; i++) {
        const f = frames[i]
        setProgress(t('studio.uploadingStep', { current: i + 1, total: frames.length }))
        const stepId = crypto.randomUUID()
        const imageUrl = await uploadScreenshot(supabase, user, demo.id, stepId, f.blob)
        // A frame extracted from the video carries its source timestamp; pair it
        // with the next frame's time (or +5s) to form the clip's trim range.
        const isClip = videoUrl != null && f.timestamp != null
        const nextTs = frames[i + 1]?.timestamp
        const inTs = f.timestamp ?? 0
        const outTs = nextTs != null && nextTs > inTs ? nextTs : inTs + 5
        steps.push({
          id: stepId,
          position: i,
          image_url: imageUrl,
          image_width: f.width,
          image_height: f.height,
          hotspots: [],
          ...(mode === 'video'
            ? isClip
              ? { media_kind: 'clip' as const, clip: { src: videoUrl!, in: inTs, out: outTs, speed: 1 } }
              : { media_kind: 'still' as const }
            : {}),
        })
      }
      await replaceSteps(supabase, demo.id, steps)
      router.push(`/studio/edit?id=${demo.id}`)
    } catch (err) {
      setError(errorMessage(err, 'Failed to create demo.'))
      setCreating(false)
    }
  }, [frames, user, router, t, mode])

  // Sandbox demos are captured by the browser extension (it serialises live pages
  // into editable HTML clones), not from uploaded frames. Create the empty demo
  // here, then the user connects the extension to it and captures pages.
  const createSandboxDemo = useCallback(async () => {
    if (!supabase || !user) {
      setError(t('studio.needAccount'))
      return
    }
    setCreating(true)
    setError(null)
    try {
      const demo = await createDemo(supabase, user, t('studio.untitled'), 'sandbox')
      router.push(`/studio/edit?id=${demo.id}`)
    } catch (err) {
      setError(errorMessage(err, 'Failed to create demo.'))
      setCreating(false)
    }
  }, [user, router, t])

  const MODES: ModeMeta[] = [
    {
      key: 'standard',
      icon: 'layers',
      badge: { label: t('studio.ndBadgeMostUsed'), tone: 'primary' },
      features: [t('studio.ndStandardF1'), t('studio.ndStandardF2'), t('studio.ndStandardF3')],
      capabilities: [
        { icon: 'layers', titleKey: 'studio.ndCapStd1T', bodyKey: 'studio.ndCapStd1B' },
        { icon: 'cursor', titleKey: 'studio.ndCapStd2T', bodyKey: 'studio.ndCapStd2B' },
        { icon: 'eye', titleKey: 'studio.ndCapStd3T', bodyKey: 'studio.ndCapStd3B' },
      ],
    },
    {
      key: 'video',
      icon: 'film',
      features: [t('studio.ndVideoF1'), t('studio.ndVideoF2'), t('studio.ndVideoF3')],
      capabilities: [
        { icon: 'film', titleKey: 'studio.ndCapVid1T', bodyKey: 'studio.ndCapVid1B' },
        { icon: 'sparkle', titleKey: 'studio.ndCapVid2T', bodyKey: 'studio.ndCapVid2B' },
        { icon: 'image', titleKey: 'studio.ndCapVid3T', bodyKey: 'studio.ndCapVid3B' },
      ],
    },
    {
      key: 'replica',
      icon: 'globe',
      badge: { label: t('studio.ndBadgeBeta'), tone: 'beta' },
      features: [t('studio.ndReplicaF1'), t('studio.ndReplicaF2'), t('studio.ndReplicaF3')],
      capabilities: [
        { icon: 'globe', titleKey: 'studio.ndCapRep1T', bodyKey: 'studio.ndCapRep1B' },
        { icon: 'repeat', titleKey: 'studio.ndCapRep2T', bodyKey: 'studio.ndCapRep2B' },
        { icon: 'cursor', titleKey: 'studio.ndCapRep3T', bodyKey: 'studio.ndCapRep3B' },
      ],
    },
    {
      key: 'sandbox',
      icon: 'sparkle',
      badge: { label: t('studio.ndBadgeBeta'), tone: 'beta' },
      features: [t('studio.ndSandboxF1'), t('studio.ndSandboxF2'), t('studio.ndSandboxF3')],
      capabilities: [
        { icon: 'sparkle', titleKey: 'studio.ndCapSbx1T', bodyKey: 'studio.ndCapSbx1B' },
        { icon: 'cursor', titleKey: 'studio.ndCapSbx2T', bodyKey: 'studio.ndCapSbx2B' },
        { icon: 'eye', titleKey: 'studio.ndCapSbx3T', bodyKey: 'studio.ndCapSbx3B' },
      ],
    },
  ]

  const modeName = (k: DemoType) =>
    k === 'standard' ? t('studio.ndStandard')
      : k === 'video' ? t('studio.ndVideo')
      : k === 'replica' ? t('studio.ndReplica')
      : t('studio.ndSandbox')

  const active = MODES.find((m) => m.key === mode)!
  const helper =
    mode === 'standard' ? t('studio.ndHelperStandard')
      : mode === 'video' ? t('studio.ndHelperVideo')
      : mode === 'replica' ? t('studio.ndHelperReplica')
      : t('studio.ndHelperSandbox')
  const hint =
    mode === 'standard' ? t('studio.ndHintStandard')
      : mode === 'video' ? t('studio.ndHintVideo')
      : mode === 'replica' ? t('studio.ndHintReplica')
      : t('studio.ndHintSandbox')

  return (
    <div className="cs-app max-w-6xl mx-auto px-6 py-10" style={{ color: 'var(--text)' }}>
      {/* Heading */}
      <div className="text-center mb-8">
        <span className="block mb-3" style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>
          {t('studio.ndEyebrow')}
        </span>
        <h1 style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', margin: 0 }}>{t('studio.ndTitle')}</h1>
        <p className="mt-2.5 mx-auto" style={{ maxWidth: 560, color: 'var(--text-muted)', fontSize: 16, lineHeight: 1.5 }}>
          {t('studio.ndSubtitle')}
        </p>
      </div>

      {!online && (
        <div className="mb-6 p-4 rounded-lg text-sm" style={{ background: 'var(--primary-softer)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>
          {t('studio.offlineNotice')}
        </div>
      )}

      {/* Capture-style tiles */}
      <div className="grid gap-4 mb-8" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
        {MODES.map((m) => {
          const Icon = Icons[m.icon]
          const selected = m.key === mode
          return (
            <button
              key={m.key}
              type="button"
              onClick={() => setMode(m.key)}
              className="relative text-left flex flex-col overflow-hidden transition-all"
              style={{
                background: 'var(--panel)',
                border: `1.5px solid ${selected ? 'var(--primary)' : 'var(--border)'}`,
                borderRadius: 'var(--r-xl)',
                boxShadow: selected ? 'var(--sh-md)' : 'var(--sh-sm)',
              }}
            >
              {selected && (
                <span
                  className="absolute grid place-items-center"
                  style={{ top: 14, right: 14, width: 24, height: 24, borderRadius: 999, background: 'var(--primary)', color: '#fff', boxShadow: 'var(--sh-primary)' }}
                >
                  <Icons.check size={14} />
                </span>
              )}
              <div className="p-5 pb-4">
                <span className="grid place-items-center" style={{ width: 42, height: 42, borderRadius: 12, background: 'var(--primary-soft)', color: 'var(--primary-ink)' }}>
                  <Icon size={22} />
                </span>
                <div className="flex items-center gap-2.5" style={{ margin: '16px 0 5px' }}>
                  <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' }}>{modeName(m.key)}</span>
                  {m.badge && (
                    <span
                      style={{
                        fontSize: 10, fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', padding: '3px 8px', borderRadius: 6,
                        color: m.badge.tone === 'beta' ? 'var(--teal)' : 'var(--primary-ink)',
                        background: m.badge.tone === 'beta' ? 'var(--teal-soft)' : 'var(--primary-soft)',
                      }}
                    >
                      {m.badge.label}
                    </span>
                  )}
                </div>
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: 'var(--text-muted)' }}>
                  {modeDesc(t, m.key)}
                </p>
              </div>
              <div className="flex flex-col gap-2.5" style={{ padding: '13px 20px 18px', borderTop: '1px solid var(--border)', background: 'var(--surface)' }}>
                {m.features.map((f, i) => (
                  <div key={i} className="flex items-center gap-2.5" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)' }}>
                    <span className="grid place-items-center" style={{ width: 18, height: 18, borderRadius: 6, background: 'var(--primary-soft)', color: 'var(--primary-ink)', flexShrink: 0 }}>
                      <Icons.check size={12} />
                    </span>
                    {f}
                  </div>
                ))}
              </div>
            </button>
          )
        })}
      </div>

      {/* Contextual start panel */}
      <div
        className="grid overflow-hidden"
        style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--r-xl)', boxShadow: 'var(--sh-sm)', gridTemplateColumns: 'minmax(0,1.15fr) minmax(0,1fr)' }}
      >
        {/* Left: start / capture */}
        <div className="p-7">
          <span className="block mb-2.5" style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>
            {t('studio.ndGetStarted')} · {modeName(mode)}
          </span>
          <h2 style={{ margin: '0 0 6px', fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em' }}>
            {t('studio.ndStartTitle')}
          </h2>
          <p style={{ margin: '0 0 22px', fontSize: 14, lineHeight: 1.5, color: 'var(--text-muted)', maxWidth: 440 }}>{helper}</p>

          {mode === 'replica' && (
            <div className="flex items-center gap-3 mb-4 p-3 rounded-lg" style={{ background: 'var(--surface)', border: '1px solid var(--border)', maxWidth: 440 }}>
              <Icons.globe size={16} />
              <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{t('studio.ndCloneCaptureNote')}</span>
              <a href={EXTENSION_STORE_URL} target="_blank" rel="noopener noreferrer" className="btn btn-ghost" style={{ marginLeft: 'auto', flexShrink: 0 }}>
                <Icons.download size={14} /> {t('studio.ndInstallExtension')}
              </a>
            </div>
          )}

          {mode === 'sandbox' ? (
            <div className="rounded-xl p-5" style={{ background: 'var(--surface)', border: '1px solid var(--border)', maxWidth: 460 }}>
              <div className="flex items-center gap-3 mb-3">
                <Icons.sparkle size={18} />
                <span style={{ fontSize: 13.5, fontWeight: 700 }}>{t('studio.ndSandboxCaptureTitle')}</span>
              </div>
              <p style={{ fontSize: 12.5, lineHeight: 1.5, color: 'var(--text-muted)', margin: '0 0 16px' }}>
                {t('studio.ndSandboxCaptureNote')}
              </p>
              <div className="flex items-center gap-3 flex-wrap">
                <button onClick={createSandboxDemo} disabled={creating} className="btn btn-primary">
                  {creating ? progress || t('common.loading') : t('studio.ndSandboxCreate')}
                </button>
                <a href={EXTENSION_STORE_URL} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                  <Icons.download size={14} /> {t('studio.ndInstallExtension')}
                </a>
              </div>
              {error && <span className="block mt-3" style={{ fontSize: 12, color: 'var(--rose)' }}>{error}</span>}
            </div>
          ) : (
          <>
              {!videoBlob && (
                <div className="flex flex-wrap items-center gap-3">
                  <ScreenRecorder onRecorded={setVideoBlob} />
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-dim)' }}>{t('studio.or')}</span>
                  <MediaUploader onVideo={setVideoBlob} onImages={addFrames} />
                </div>
              )}

              {videoBlob && (
                <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold">{t('studio.extractStep')}</h3>
                    <button onClick={() => setVideoBlob(null)} style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {t('studio.useDifferentSource')}
                    </button>
                  </div>
                  <FrameExtractor videoBlob={videoBlob} onFrames={addFrames} />
                </div>
              )}

              <div className="flex items-center gap-2 mt-5" style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>
                <Icons.check size={14} />
                <span>{hint}</span>
              </div>

              {frames.length > 0 && (
                <div className="rounded-xl p-4 mt-5" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                  <h3 className="font-semibold mb-3">{t('studio.stepsCaptured', { count: frames.length })}</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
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
                    <button onClick={createDemoFromFrames} disabled={creating} className="btn btn-primary">
                      {creating ? progress || t('common.loading') : t('studio.createDemo')}
                    </button>
                    {error && <span style={{ fontSize: 12, color: 'var(--rose)' }}>{error}</span>}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right: capabilities */}
        <div className="p-7" style={{ background: 'var(--surface)', borderLeft: '1px solid var(--border)' }}>
          <span className="block mb-4" style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>
            {t('studio.ndWhatYouCanDo')}
          </span>
          <div className="flex flex-col gap-4">
            {active.capabilities.map((c, i) => {
              const Icon = Icons[c.icon]
              return (
                <div key={i} className="flex items-start gap-3">
                  <span className="grid place-items-center" style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--primary-soft)', color: 'var(--primary-ink)', flexShrink: 0 }}>
                    <Icon size={18} />
                  </span>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 700 }}>{t(c.titleKey)}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>{t(c.bodyKey)}</div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <p className="text-center mt-6" style={{ fontSize: 13, color: 'var(--text-dim)' }}>{t('studio.recordRecommend')}</p>
    </div>
  )
}

/** Tile body copy shown for the non-selected modes (selected shows the live helper). */
function modeDesc(t: (k: string) => string, k: DemoType): string {
  return k === 'standard' ? t('studio.ndStandardDesc')
    : k === 'video' ? t('studio.ndVideoDesc')
    : k === 'replica' ? t('studio.ndReplicaDesc')
    : t('studio.ndSandboxDesc')
}
