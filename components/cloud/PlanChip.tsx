'use client'

import { useTranslation } from 'react-i18next'
import { useOrg } from '@/lib/org-context'

/**
 * Top-bar plan chip for Cloud self-serve orgs: "Trial · N days left" or
 * "Free plan", linking to checkout. Renders nothing for paid / unlimited orgs
 * (which includes every self-hosted install and company-code org).
 */
export default function PlanChip() {
  const { t } = useTranslation()
  const { plan, trialDaysLeft, canManageOrg, loading } = useOrg()
  if (loading || (plan !== 'trial' && plan !== 'free')) return null

  const label =
    plan === 'trial' ? t('plan.chip.trial', { count: trialDaysLeft }) : t('plan.chip.free')
  const urgent = plan === 'free' || trialDaysLeft <= 3

  const style: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '4px 10px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 600,
    whiteSpace: 'nowrap',
    textDecoration: 'none',
    color: '#fff',
    background: urgent ? '#FA7A05' : 'rgba(255,255,255,0.12)',
    border: '1px solid rgba(255,255,255,0.18)',
  }

  // Only admins can buy seats; members see the status without the CTA.
  if (!canManageOrg) return <span className="plan-chip" style={style}>{label}</span>
  return (
    <a href="/checkout/" className="plan-chip" style={style} title={t('plan.upgrade')}>
      {label}
      <span aria-hidden style={{ opacity: 0.85 }}>· {t('plan.upgrade')}</span>
    </a>
  )
}
