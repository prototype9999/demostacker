'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Image from 'next/image'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { resolveShare, getPublishedDemoById } from '@/lib/studio/share-service'
import { useShareTracker } from '@/lib/studio/use-share-tracker'
import { readReplayConsent, saveReplayConsent, type ReplayConsent } from '@/lib/studio/replay-consent'
import type { ResolvedShare } from '@/lib/studio/share-types'
import type { DemoWithSteps } from '@/lib/studio/types'
import DemoPlayer from '@/components/studio/player/DemoPlayer'
import SharedStackPlayer from '@/components/share/SharedStackPlayer'
import SandboxShare from '@/components/studio/sandbox/SandboxShare'
import ShareWelcome from '@/components/share/ShareWelcome'
import ReplayConsentBar from '@/components/share/ReplayConsentBar'
import HubShareView from '@/components/studio/hub/HubShareView'

function SharedContent() {
  const { t } = useTranslation()
  const params = useSearchParams()
  const token = params.get('token')
  const embed = params.get('embed') === '1'
  const [resolved, setResolved] = useState<ResolvedShare | null>(null)
  const [demo, setDemo] = useState<DemoWithSteps | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [gatePassed, setGatePassed] = useState(false)
  const [email, setEmail] = useState<string | null>(null)
  const [viewerName, setViewerName] = useState<string | null>(null)

  const [consent, setConsent] = useState<ReplayConsent>(null)
  // Never ask or replay on a booth kiosk (one visitor can't answer for the next) or
  // inside an embed (no room to ask on someone else's page).
  const canReplay = !embed && params.get('booth') !== '1'

  const tracker = useShareTracker(resolved, token, email, viewerName, gatePassed, canReplay && consent === 'yes')
  const { trackStep, trackComplete } = tracker

  useEffect(() => {
    if (!supabase || !token) {
      setState('error')
      return
    }
    resolveShare(supabase, token)
      .then(async (r) => {
        if (!r) {
          setState('error')
          return
        }
        if (r.share.target_kind === 'demo' && r.share.demo_id) {
          const d = await getPublishedDemoById(supabase!, r.share.demo_id)
          if (!d) {
            setState('error')
            return
          }
          setDemo(d)
        }
        // Public links with no gate go straight to the content — the welcome
        // screen only renders when the owner asks for viewer details (or for
        // invite links, which always confirm the recipient's email).
        const gate = r.share.audience === 'invite'
          ? 'email'
          : r.share.gate_mode ?? (r.share.require_email ? 'email' : 'none')
        if (gate === 'none') setGatePassed(true)
        setConsent(readReplayConsent(r.share.id))
        setResolved(withPlanBranding(r))
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [token])

  if (state === 'loading') return <Centered>{t('share.loading')}</Centered>
  if (state === 'error' || !resolved) return <Centered>{t('share.unavailable')}</Centered>

  if (!gatePassed) {
    return (
      <ShareWelcome
        resolved={resolved}
        onContinue={(e, n) => {
          setEmail(e)
          setViewerName(n ?? null)
          setGatePassed(true)
        }}
      />
    )
  }

  const consentBar = canReplay && (
    <ReplayConsentBar
      consent={consent}
      onChange={(value) => {
        saveReplayConsent(resolved.share.id, value)
        setConsent(value)
      }}
    />
  )

  // Hub shares are fully branded pages — they carry their own chrome, so no
  // navy header. Booth mode on a kiosk display via ?booth=1.
  if (resolved.share.target_kind === 'hub' && resolved.share.hub_snapshot) {
    return (
      <div className="flex flex-col h-[100dvh]">
        <div className="flex-1 min-h-0 overflow-auto">
          <HubShareView
            resolved={resolved}
            boothParam={params.get('booth') === '1'}
            tracker={tracker}
            urlToken={token}
            initialView={params.get('view')}
            viewerEmail={email}
            viewerName={viewerName}
          />
        </div>
        {consentBar}
      </div>
    )
  }

  const brand = resolved.share.brand_snapshot
  return (
    <div className="flex flex-col h-screen" style={{ background: demo?.style?.shareBg || 'var(--bg)' }}>
      {/* Embedded iframes show clean content without the title header. */}
      {!embed && (
        <header className="flex items-center gap-3 px-4 h-12 shrink-0" style={{ background: brand?.header_color || '#14213D' }}>
          <Image src={brand?.logo_url || '/favicon.png'} alt="" width={28} height={28} style={{ borderRadius: 6, objectFit: 'contain' }} />
          <span className="text-white font-semibold truncate">{resolved.share.title}</span>
        </header>
      )}
      <div className="flex-1 min-h-0">
        {resolved.share.target_kind === 'stack' && resolved.share.stack_snapshot ? (
          <SharedStackPlayer
            stack={resolved.share.stack_snapshot}
            onItemView={(index, item) => (item ? tracker.trackItemOpen(item) : trackStep(index))}
          />
        ) : demo && demo.demo_type === 'sandbox' ? (
          <SandboxShare demoId={demo.id} />
        ) : demo ? (
          <DemoPlayer
            steps={demo.steps}
            title={demo.title}
            intro={demo.intro}
            outro={demo.outro}
            sections={demo.sections}
            tour={demo.tour}
            freeRoam={demo.demo_type === 'replica'}
            autoplay={demo.autoplay ?? true}
            demoStyle={demo.style}
            onStepChange={trackStep}
            onComplete={trackComplete}
          />
        ) : (
          <Centered>{t('share.unavailable')}</Centered>
        )}
      </div>
      {consentBar}
    </div>
  )
}

// Free Cloud plan: the hub's own "Powered by DemoStacker" footer is forced on.
// Decided server-side (get_share_by_token.branding_required), so switching the
// toggle off in the hub (and thus the snapshot) can't remove it.
function withPlanBranding(r: ResolvedShare): ResolvedShare {
  const snap = r.share.hub_snapshot
  if (!r.share.branding_required || !snap) return r
  return {
    ...r,
    share: { ...r.share, hub_snapshot: { ...snap, brand: { ...snap.brand, show_powered_by: true } } },
  }
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="flex items-center justify-center h-screen text-sm"
      style={{ background: 'var(--bg)', color: 'var(--text-muted)' }}
    >
      {children}
    </div>
  )
}

export default function SharePage() {
  return (
    <Suspense fallback={<Centered>…</Centered>}>
      <SharedContent />
    </Suspense>
  )
}
