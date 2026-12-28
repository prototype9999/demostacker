'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import { useDashboardData } from '@/components/studio/home/DashboardData'
import { listOwnHubs, setHubStatus } from '@/lib/studio/hub-service'
import type { Hub } from '@/lib/studio/hub-types'
import { Toggle } from '@/components/org-admin/ui'

function IconHome() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
    </svg>
  )
}
function IconFilm() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4" />
    </svg>
  )
}
function IconVideo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="6" width="12" height="12" rx="2" />
      <path d="m15 10 6-3v10l-6-3" />
    </svg>
  )
}
function IconLayers() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m12 3 9 5-9 5-9-5 9-5z" />
      <path d="m3 12 9 5 9-5" />
      <path d="m3 17 9 5 9-5" />
    </svg>
  )
}
function IconChart() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20h16" />
      <path d="M7 16v-5M12 16V6M17 16v-8" />
    </svg>
  )
}
function IconBuilding() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="3" width="16" height="18" rx="1" />
      <path d="M9 21v-4h6v4M8 7h.01M12 7h.01M16 7h.01M8 11h.01M12 11h.01M16 11h.01" />
    </svg>
  )
}

const ICONS = {
  home: IconHome,
  film: IconFilm,
  video: IconVideo,
  layers: IconLayers,
  chart: IconChart,
  building: IconBuilding,
} as const

/**
 * Studio side navigation from the home-dashboard design. Replaces the
 * horizontal studio sub-nav. Hidden on the full-bleed editor.
 */
export default function StudioRail() {
  const { t } = useTranslation()
  const pathname = usePathname().replace(/\/$/, '') || '/'
  const { canCreate, canManageOrg } = useOrg()
  const { data } = useDashboardData()
  const followUps = (data?.rows ?? []).filter(
    (r) => r.status === 'hot' || r.status === 'engaged' || r.status === 'stalled',
  ).length

  const items: { key: string; href: string; label: string; icon: keyof typeof ICONS; count?: number }[] = [
    { key: '/studio', href: '/studio', label: t('home.navHome'), icon: 'home', count: followUps },
    ...(canCreate ? [
      { key: '/studio/demos', href: '/studio/demos', label: t('home.navDemos'), icon: 'film' as const },
      { key: '/studio/record', href: '/studio/record', label: t('home.navRecord'), icon: 'video' as const },
    ] : []),
    { key: '/studio/content', href: '/studio/content', label: t('home.navContent'), icon: 'layers' },
    { key: '/studio/analytics', href: '/studio/analytics', label: t('home.navAnalytics'), icon: 'chart' },
    ...(canManageOrg ? [
      { key: '/org-admin', href: '/org-admin?tab=teams', label: t('home.navTeams'), icon: 'building' as const },
    ] : []),
  ]

  const activeKey = items
    .filter((i) => i.key !== '/org-admin')
    .sort((a, b) => b.key.length - a.key.length)
    .find((i) => pathname === i.key || pathname.startsWith(i.key + '/'))?.key ?? ''

  return (
    <aside
      style={{
        flex: '0 0 232px',
        maxWidth: '100%',
        boxSizing: 'border-box',
        padding: '20px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
        background: 'var(--panel)',
        borderRight: '1px solid var(--border)',
        minHeight: '100%',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ padding: '0 12px 6px', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text)' }}>
          {t('home.railLabel')}
        </span>
        <nav aria-label={t('home.railLabel')} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {items.map((item) => {
            const on = item.key === activeKey
            const Icon = ICONS[item.icon]
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={on ? 'page' : undefined}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  width: '100%',
                  minHeight: 44,
                  padding: '0 12px',
                  borderRadius: 'var(--r-md)',
                  fontSize: 14,
                  textAlign: 'left',
                  textDecoration: 'none',
                  background: on ? 'var(--primary-soft)' : 'transparent',
                  color: on ? 'var(--primary-ink)' : 'var(--text)',
                  fontWeight: on ? 700 : 600,
                }}
              >
                <Icon />
                <span style={{ flex: '1 1 auto' }}>{item.label}</span>
                {item.count ? (
                  <span style={{ fontFamily: 'var(--font-mono, ui-monospace, monospace)', fontSize: 12, fontWeight: 600, color: 'var(--text)', background: 'var(--surface-hover)', padding: '2px 8px', borderRadius: 'var(--r-pill)' }}>
                    {item.count}
                  </span>
                ) : null}
              </Link>
            )
          })}
        </nav>
      </div>
      <LiveHubCard />
    </aside>
  )
}

function LiveHubCard() {
  const { t } = useTranslation()
  const { user } = useStudioAuth()
  const [hub, setHub] = useState<Hub | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!supabase || !user) {
      setReady(true)
      return
    }
    listOwnHubs(supabase, user)
      .then((hubs) => {
        const open = hubs.filter((h) => !h.archived_at && h.page?.sampleKey !== 'onboarding-sample-hub')
        const live = open.find((h) => h.booth_enabled && h.status === 'live')
          ?? open.find((h) => h.status === 'live')
          ?? open[0]
          ?? null
        setHub(live)
      })
      .catch(() => setHub(null))
      .finally(() => setReady(true))
  }, [user])

  const online = hub?.status === 'live'

  const toggle = async (next: boolean) => {
    if (!hub || !supabase || !user) return
    const status = next ? 'live' : 'draft'
    const prev = hub.status
    setHub({ ...hub, status })
    try {
      await setHubStatus(supabase, user, hub.id, status)
    } catch {
      setHub({ ...hub, status: prev })
    }
  }

  return (
    <div style={{ marginTop: 'auto', padding: 14, border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', background: 'var(--bg)', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text)' }}>
          {t('home.liveHub')}
        </span>
        {online ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: 'var(--rose)', background: 'var(--rose-soft)', padding: '3px 8px', borderRadius: 'var(--r-pill)' }}>
            <span style={{ width: 6, height: 6, borderRadius: 99, background: 'var(--rose)' }} />
            {t('home.live')}
          </span>
        ) : null}
      </div>
      {ready && hub ? (
        <>
          <Link href={`/studio/content?hub=${hub.id}&screen=preview`} style={{ fontSize: 14, fontWeight: 700, letterSpacing: '-0.01em', color: 'var(--text)', textDecoration: 'none' }}>
            {hub.name}
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{online ? t('home.online') : t('home.offline')}</span>
            <Toggle checked={online} onChange={toggle} ariaLabel={online ? t('home.online') : t('home.offline')} />
          </div>
        </>
      ) : (
        <Link href="/studio/content" style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)', textDecoration: 'none' }}>
          {ready ? t('home.noLiveHub') : t('common.loading')}
        </Link>
      )}
    </div>
  )
}
