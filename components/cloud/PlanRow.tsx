'use client'

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { fetchEntitlements, type Entitlements } from '@/lib/billing/entitlements'

/**
 * Workspace-tab plan summary for Cloud self-serve orgs: current plan, trial end
 * and externally-shared hubs used. Hidden for unlimited (self-host / legacy) orgs.
 */
export default function PlanRow() {
  const { t, i18n } = useTranslation()
  const { plan, trialDaysLeft, canManageOrg, organization } = useOrg()
  const [ent, setEnt] = useState<Entitlements | null>(null)

  useEffect(() => {
    if (plan === 'unlimited') return
    fetchEntitlements(supabase).then(setEnt).catch(() => {})
  }, [plan])

  if (plan === 'unlimited') return null

  const name = t(`plan.name.${plan}`)
  let detail = ''
  if (plan === 'trial' && organization?.trial_ends_at) {
    const date = new Date(organization.trial_ends_at).toLocaleDateString(i18n.language)
    detail = t('plan.account.trialEnds', { count: trialDaysLeft, date })
  } else if (plan === 'free') {
    detail = t('plan.account.freeDetail')
  } else {
    detail = t('plan.account.paidDetail')
  }
  const limit = ent?.sharedHubLimit
  const usage =
    limit != null ? t('plan.account.hubsUsed', { used: ent?.sharedHubsUsed ?? 0, limit }) : null

  return (
    <div className="pref-row">
      <div className="pr-txt">
        <b>{t('plan.account.title', { plan: name })}</b>
        <span>{usage ? `${detail} · ${usage}` : detail}</span>
      </div>
      {canManageOrg && (
        <a href="/checkout/" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
          {plan === 'paid' ? t('plan.manage') : t('plan.upgrade')}
        </a>
      )}
    </div>
  )
}
