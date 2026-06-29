'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { getSandboxScreens, getSandboxLinkmap, logSandboxEvent } from '@/lib/studio/sandbox-service'
import type { SandboxScreen, InteractionMap } from '@/lib/studio/sandbox-types'
import SandboxPlayer from './SandboxPlayer'

/**
 * Public sandbox player for a PUBLISHED demo. Loads screens + linkmap via the anon
 * client (allowed by the `*_public_read` RLS) and logs viewer interactions to
 * sandbox_events. Rendered by the /d and /s share routes.
 */
export default function SandboxShare({ demoId }: { demoId: string }) {
  const { t } = useTranslation()
  const [screens, setScreens] = useState<SandboxScreen[]>([])
  const [interactions, setInteractions] = useState<InteractionMap>({})
  const [loading, setLoading] = useState(true)
  const sessionId = useRef<string>('')

  if (!sessionId.current && typeof crypto !== 'undefined') sessionId.current = crypto.randomUUID()

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }
    Promise.all([getSandboxScreens(supabase, demoId), getSandboxLinkmap(supabase, demoId)])
      .then(([scr, lm]) => {
        setScreens(scr)
        setInteractions(lm)
      })
      .finally(() => setLoading(false))
  }, [demoId])

  if (loading) {
    return <div className="flex items-center justify-center h-full text-sm" style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</div>
  }

  return (
    <SandboxPlayer
      screens={screens}
      interactions={interactions}
      onEvent={(screenId, selector) => {
        if (supabase) logSandboxEvent(supabase, { demoId, screenId, sessionId: sessionId.current, selector })
      }}
    />
  )
}
