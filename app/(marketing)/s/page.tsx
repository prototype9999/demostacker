'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Image from 'next/image'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { resolveShare, getPublishedDemoById } from '@/lib/studio/share-service'
import { useShareTracker } from '@/lib/studio/use-share-tracker'
import type { ResolvedShare } from '@/lib/studio/share-types'
import type { DemoWithSteps } from '@/lib/studio/types'
import DemoPlayer from '@/components/studio/player/DemoPlayer'
import ReplicaSandbox from '@/components/studio/player/ReplicaSandbox'
import LiveReplay from '@/components/studio/player/LiveReplay'
import SharedStackPlayer from '@/components/share/SharedStackPlayer'
import ShareWelcome from '@/components/share/ShareWelcome'

function SharedContent() {
  const { t } = useTranslation()
  const params = useSearchParams()
  const token = params.get('token')
  const [resolved, setResolved] = useState<ResolvedShare | null>(null)
  const [demo, setDemo] = useState<DemoWithSteps | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [gatePassed, setGatePassed] = useState(false)
  const [email, setEmail] = useState<string | null>(null)

  const { trackStep, trackComplete } = useShareTracker(resolved, email, gatePassed)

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
        setResolved(r)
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
        onContinue={(e) => {
          setEmail(e)
          setGatePassed(true)
        }}
      />
    )
  }

  const brand = resolved.share.brand_snapshot
  return (
    <div className="flex flex-col h-screen" style={{ background: 'var(--bg)' }}>
      <header className="flex items-center gap-3 px-4 h-12 shrink-0" style={{ background: brand?.header_color || '#14213D' }}>
        <Image src={brand?.logo_url || '/favicon.png'} alt="" width={28} height={28} style={{ borderRadius: 6, objectFit: 'contain' }} />
        <span className="text-white font-semibold truncate">{resolved.share.title}</span>
      </header>
      <div className="flex-1 min-h-0">
        {resolved.share.target_kind === 'stack' && resolved.share.stack_snapshot ? (
          <SharedStackPlayer stack={resolved.share.stack_snapshot} onItemView={trackStep} />
        ) : demo && demo.demo_type === 'live' ? (
          <LiveReplay demoId={demo.id} />
        ) : demo && demo.demo_type === 'replica' ? (
          <ReplicaSandbox demoId={demo.id} onScreenView={trackStep} />
        ) : demo ? (
          <DemoPlayer
            steps={demo.steps}
            title={demo.title}
            intro={demo.intro}
            outro={demo.outro}
            sections={demo.sections}
            tour={demo.tour}
            onStepChange={trackStep}
            onComplete={trackComplete}
          />
        ) : (
          <Centered>{t('share.unavailable')}</Centered>
        )}
      </div>
    </div>
  )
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
