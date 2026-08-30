'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { AppConfig } from '@/lib/types'
import { loadConfig } from '@/lib/config-service'
import { resolveEvent } from '@/lib/event-url'
import { supabase } from '@/lib/supabase'
import BoothKioskButton from '@/components/BoothKioskButton'
import BoothPlayer from '@/components/BoothPlayer'
import LandingScreen from '@/components/LandingScreen'
import BoothExperienceView from '@/components/studio/hub/BoothExperienceView'
import { listOwnHubs } from '@/lib/studio/hub-service'
import { toDemoEvent, toHubSnapshot, type Hub, type HubSnapshot } from '@/lib/studio/hub-types'
import { useViewMode } from '@/lib/view-mode-context'

function HubInner() {
  const router = useRouter()
  const eventSlugParam = useSearchParams().get('event')
  const { t } = useTranslation()
  const [authLoading, setAuthLoading] = useState(true)
  const [user, setUser] = useState<User | null>(null)
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [ownHubs, setOwnHubs] = useState<Hub[]>([])
  const [hubsLoaded, setHubsLoaded] = useState(false)
  const { viewMode, setViewMode } = useViewMode()

  // Auth gate — mirrors admin page pattern
  useEffect(() => {
    if (!supabase) {
      // Supabase not configured — allow unrestricted access (offline/USB kiosk)
      setAuthLoading(false)
      return
    }
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) {
        router.push('/login?redirect=/hub')
      } else {
        setUser(user)
        setAuthLoading(false)
      }
    })
  }, [router])

  // Load the legacy config and (authed) the user's hubs once auth is confirmed.
  useEffect(() => {
    if (authLoading) return
    loadConfig(supabase, user).then(setConfig)
    if (supabase && user) {
      listOwnHubs(supabase, user)
        .then(setOwnHubs)
        .catch(() => {})
        .finally(() => setHubsLoaded(true))
    } else {
      setHubsLoaded(true)
    }
  }, [authLoading, user])

  // A live Booth Mode hub takes over the whole Booth View: its landing, its
  // referenced stacks in the classic player, the ROI Calculator. Offline (no
  // Supabase) the USB bundle ships the same thing inside config.booth.
  const boothHub = useMemo(
    () => ownHubs.find((h) => h.layout === 'booth' && h.booth_enabled && !h.archived_at) ?? null,
    [ownHubs],
  )
  const offlineBooth = !supabase ? config?.booth ?? null : null
  const hasBoothExperience = !!boothHub || !!offlineBooth

  // The experience carries its own landing + nav — keep the Landing|Menu
  // sub-bar out of the way (ViewMode context resets to 'landing' per load).
  useEffect(() => {
    if (hasBoothExperience) setViewMode('landing')
  }, [hasBoothExperience, setViewMode])

  // boothHub implies hubsLoaded; offlineBooth implies config is loaded.
  if (boothHub || offlineBooth) {
    const snapshot: HubSnapshot = boothHub
      ? toHubSnapshot(boothHub)
      : {
          name: offlineBooth!.name,
          layout: 'booth',
          booth_enabled: true,
          template: 'event',
          content: { topics: [], buttons: offlineBooth!.buttons },
          brand: offlineBooth!.brand ?? {},
          page: offlineBooth!.page ?? {},
        }
    return (
      <div className="relative h-full">
        <BoothExperienceView
          snapshot={snapshot}
          resolveStack={(id) => {
            if (boothHub) {
              const stack = ownHubs.find((h) => h.id === id && h.layout === 'stack' && !h.archived_at)
              return stack ? toDemoEvent(stack) : null
            }
            const frozen = offlineBooth!.stacks?.[id]
            return frozen ? { id: `hub-${id.slice(0, 8)}`, name: frozen.name, topics: frozen.topics } : null
          }}
          kioskWhenFullscreen
          showKioskButton
        />
      </div>
    )
  }

  // Hold the frame blank until we know whether a booth hub owns the Booth
  // View — flashing the classic attract screen first would look broken on a
  // customized booth.
  if (supabase && (authLoading || !hubsLoaded)) {
    return <div className="h-full" style={{ background: 'var(--bg)' }} />
  }

  // The landing (attract) screen is what a booth idles on — the AppShell
  // renders us chrome-less in this mode, so it gets the kiosk toggle too.
  // Shown immediately (the landing carries no data worth gating on).
  if (viewMode === 'landing') {
    return (
      <div className="relative h-full">
        <LandingScreen />
        <BoothKioskButton className="absolute top-3 right-3 z-40" />
      </div>
    )
  }

  if (authLoading) {
    return (
      <div className="flex h-full items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div className="text-sm animate-pulse" style={{ color: 'var(--text-dim)' }}>{t('common.checkingAuth')}</div>
      </div>
    )
  }

  if (!config) {
    return (
      <div className="flex h-full items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div className="text-sm animate-pulse" style={{ color: 'var(--text-dim)' }}>{t('hub.loadingApp')}</div>
      </div>
    )
  }

  const activeEvent = resolveEvent(config.events, eventSlugParam, config.activeEventId) ?? null
  return <BoothPlayer topics={activeEvent?.topics ?? []} />
}

export default function HubPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center" style={{ background: 'var(--bg)' }}>
          <div className="text-sm animate-pulse" style={{ color: 'var(--text-dim)' }} />
        </div>
      }
    >
      <HubInner />
    </Suspense>
  )
}
