'use client'

import { useState, useCallback, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import { createDemo, errorMessage } from '@/lib/studio/demo-service'
import { getDefaultTheme, themeToStylePatch } from '@/lib/studio/theme-service'
import { Icons } from '@/components/studio/content/icons'
import type { DemoType } from '@/lib/studio/types'

// Chrome Web Store listing for the DemoStacker capture extension.
const EXTENSION_STORE_URL =
  'https://chromewebstore.google.com/detail/demostacker/bljibpedoicepdpnenkmnhpffpffmjmj'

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
  const { canCreate, organization, loading: orgLoading } = useOrg()

  // Creating demos is a creator/admin capability; redirect viewers away.
  useEffect(() => {
    if (!orgLoading && !canCreate) router.replace('/studio/content')
  }, [orgLoading, canCreate, router])

  const [mode, setMode] = useState<DemoType>('standard')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Capture moved into the editor: this page only picks a style and creates an
  // empty demo of that type, then lands in the editor with ?capture=1 so the
  // record/upload (or extension) step opens there with room to work.
  const captureNow = useCallback(async () => {
    if (!supabase || !user) {
      setError(t('studio.needAccount'))
      return
    }
    setCreating(true)
    setError(null)
    try {
      // New demos start from the workspace default theme (best-effort — theme
      // trouble must never block creation).
      const theme = organization ? await getDefaultTheme(supabase, organization.id).catch(() => null) : null
      const demo = await createDemo(supabase, user, t('studio.untitled'), mode, theme ? { ...themeToStylePatch(theme) } : undefined)
      router.push(`/studio/edit?id=${demo.id}&capture=1`)
    } catch (err) {
      setError(errorMessage(err, 'Failed to create demo.'))
      setCreating(false)
    }
  }, [user, router, t, mode, organization])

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
      : t('studio.ndSandbox')

  const active = MODES.find((m) => m.key === mode)!
  const helper =
    mode === 'standard' ? t('studio.ndHelperStandard')
      : mode === 'video' ? t('studio.ndHelperVideo')
      : t('studio.ndHelperSandbox')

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
      <div className="grid gap-4 mb-8" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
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
        {/* Left: launch the editor (capture happens there now) */}
        <div className="p-7">
          <span className="block mb-2.5" style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>
            {t('studio.ndSelected')} · {modeName(mode)}
          </span>
          <h2 style={{ margin: '0 0 6px', fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em' }}>
            {t('studio.ndBuildTitle', { mode: modeName(mode) })}
          </h2>
          <p style={{ margin: '0 0 22px', fontSize: 14, lineHeight: 1.5, color: 'var(--text-muted)', maxWidth: 440 }}>{helper}</p>

          <div className="flex items-center gap-3 flex-wrap">
            <button onClick={captureNow} disabled={creating} className="btn btn-primary">
              <Icons.cursor size={17} /> {creating ? t('common.loading') : t('studio.ndCaptureNow')}
            </button>
            <a href={EXTENSION_STORE_URL} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
              <Icons.download size={14} /> {t('studio.ndInstallExtension')}
            </a>
          </div>

          <div className="flex items-center gap-2 mt-5" style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>
            <Icons.check size={14} />
            <span>{t('studio.ndCaptureNowNote')}</span>
          </div>
          {error && <span className="block mt-3" style={{ fontSize: 12, color: 'var(--rose)' }}>{error}</span>}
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
    : t('studio.ndSandboxDesc')
}
