'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { useOrg } from '@/lib/org-context'
import { isCloudEdition } from '@/lib/edition'
import { billingAuthHeaders } from '@/lib/billing/client-auth-header'

/** Opens Stripe Customer Portal for the current org (Cloud only). */
export default function ManageBillingButton() {
  const { t } = useTranslation()
  const { organization, canManageOrg } = useOrg()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!isCloudEdition() || !canManageOrg || !organization?.id) return null

  const status = organization.subscription_status || 'none'
  const hasCustomer = !!organization.stripe_customer_id
  const hasLiveSubscription = !!organization.stripe_subscription_id
  // past_due only counts while a subscription id remains (canceled clears it).
  const subscribed =
    status === 'active' ||
    status === 'trialing' ||
    (status === 'past_due' && hasLiveSubscription)

  const openPortal = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/billing/portal', {
        method: 'POST',
        headers: await billingAuthHeaders(),
        body: JSON.stringify({ organizationId: organization.id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || t('billing.portalUnavailable'))
      if (data.url) window.location.href = data.url as string
      else throw new Error(t('billing.noPortalUrl'))
    } catch (err) {
      setError(err instanceof Error ? err.message : t('billing.portalError'))
      setBusy(false)
    }
  }

  const statusLabel = (() => {
    switch (status) {
      case 'active':
        return t('billing.statusActive')
      case 'trialing':
        return t('billing.statusTrialing')
      case 'past_due':
        return t('billing.statusPastDue')
      case 'canceled':
        return t('billing.statusCanceled')
      default:
        return t('billing.statusNone')
    }
  })()

  const intervalLabel =
    organization.billing_interval === 'year'
      ? t('billing.intervalYear')
      : organization.billing_interval === 'month'
        ? t('billing.intervalMonth')
        : null

  return (
    <div style={{ display: 'inline-flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'right' }}>
        <span>{t('billing.planLabel')}: {statusLabel}</span>
        {intervalLabel ? <span> · {intervalLabel}</span> : null}
      </div>
      {subscribed && hasCustomer ? (
        <button
          type="button"
          onClick={openPortal}
          disabled={busy}
          style={{
            padding: '8px 14px',
            borderRadius: 8,
            border: '1px solid var(--border, #e5e7eb)',
            background: 'var(--surface, #fff)',
            fontWeight: 600,
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          {busy ? t('billing.opening') : t('billing.manage')}
        </button>
      ) : (
        <Link
          href="/pricing"
          style={{
            padding: '8px 14px',
            borderRadius: 8,
            border: '1px solid var(--border, #e5e7eb)',
            background: 'var(--surface, #fff)',
            fontWeight: 600,
            fontSize: 13,
            textDecoration: 'none',
            color: 'inherit',
          }}
        >
          {t('billing.subscribe')}
        </Link>
      )}
      {error && <span style={{ color: '#b91c1c', fontSize: 12 }}>{error}</span>}
    </div>
  )
}
