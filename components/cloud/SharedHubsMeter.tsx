'use client'

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { fetchEntitlements, type Entitlements } from '@/lib/billing/entitlements'

/**
 * "Shared externally: 1 of 1" note for Trial / Free Cloud orgs, so the hub limit
 * is visible before anyone hits it. Renders nothing on unlimited / paid plans.
 */
export default function SharedHubsMeter() {
  const { t } = useTranslation()
  const { plan } = useOrg()
  const [ent, setEnt] = useState<Entitlements | null>(null)

  useEffect(() => {
    if (plan !== 'trial' && plan !== 'free') return
    fetchEntitlements(supabase).then(setEnt).catch(() => {})
  }, [plan])

  if (!ent || ent.sharedHubLimit == null) return null
  return (
    <p className="sub" style={{ marginTop: 4, fontSize: 12.5 }}>
      {t('plan.hubsMeter', { used: ent.sharedHubsUsed, limit: ent.sharedHubLimit })}
      {' · '}
      <a href="/checkout/" style={{ color: 'var(--primary)', fontWeight: 600 }}>{t('plan.upgrade')}</a>
    </p>
  )
}
