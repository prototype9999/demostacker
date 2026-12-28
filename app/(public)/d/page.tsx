'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Image from 'next/image'
import { supabase } from '@/lib/supabase'
import { getDemoByToken } from '@/lib/studio/demo-service'
import type { DemoWithSteps } from '@/lib/studio/types'
import DemoPlayer from '@/components/studio/player/DemoPlayer'
import SandboxShare from '@/components/studio/sandbox/SandboxShare'
import { bundledSampleDemo } from '@/lib/onboarding/sample-catalog'
import { getLocalDemo } from '@/lib/onboarding/local-demos'
import i18n from '@/lib/i18n'

// Public, unauthenticated share player. Static page that reads ?token= and
// fetches a PUBLISHED demo via the anon client (allowed by public-read RLS).
// Bundled ?sample= and offline ?local= copies play without a database.
function SharedDemo() {
  const params = useSearchParams()
  const token = params.get('token')
  const sample = params.get('sample')
  const local = params.get('local')
  const embed = params.get('embed') === '1'
  const [demo, setDemo] = useState<DemoWithSteps | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    if (sample) {
      const bundled = bundledSampleDemo(sample, (key) => String(i18n.t(key)))
      if (bundled) {
        setDemo(bundled)
        setState('ready')
      } else {
        setState('error')
      }
      return
    }
    if (local) {
      const stored = getLocalDemo(local)
      if (stored) {
        setDemo(stored)
        setState('ready')
      } else {
        setState('error')
      }
      return
    }
    if (!supabase || !token) {
      setState('error')
      return
    }
    getDemoByToken(supabase, token)
      .then((d) => {
        if (d) {
          setDemo(d)
          setState('ready')
        } else {
          setState('error')
        }
      })
      .catch(() => setState('error'))
  }, [token, sample, local])

  if (state === 'loading') {
    return <Centered>Loading demo…</Centered>
  }
  if (state === 'error' || !demo) {
    return <Centered>This demo is unavailable or no longer shared.</Centered>
  }

  return (
    <div className="flex flex-col h-screen" style={{ background: demo.style?.shareBg || 'var(--bg)' }}>
      {/* Embedded iframes (hub players, external sites) show clean content without the header. */}
      {!embed && (
        <header className="flex items-center gap-3 px-4 h-12" style={{ background: '#14213D' }}>
          <Image src="/favicon.png" alt="DemoStacker" width={28} height={28} style={{ borderRadius: 6 }} />
          <span className="text-white font-semibold">{demo.title}</span>
        </header>
      )}
      <div className="flex-1 min-h-0">
        {demo.demo_type === 'sandbox' ? (
          <SandboxShare demoId={demo.id} />
        ) : (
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
          />
        )}
      </div>
    </div>
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-center h-screen text-sm" style={{ background: 'var(--bg)', color: 'var(--text-muted)' }}>
      {children}
    </div>
  )
}

export default function SharePage() {
  return (
    <Suspense fallback={<Centered>Loading…</Centered>}>
      <SharedDemo />
    </Suspense>
  )
}
