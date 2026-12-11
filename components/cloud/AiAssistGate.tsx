'use client'

import { useTranslation } from 'react-i18next'
import { useOrg } from '@/lib/org-context'
import { isCloudEdition } from '@/lib/edition'

/**
 * Wraps AI Assist UI. The UI is public; the AI itself runs only in DemoStacker
 * Cloud's private Edge Functions (see docs/cloud-extensions.md). Shows the
 * children on Cloud when the org is entitled (trial / paid / feature flag),
 * an upgrade prompt on Cloud otherwise, and nothing in Community Edition.
 */
export default function AiAssistGate({
  children,
  upgradeHref = '/checkout/',
  fallback,
}: {
  children: React.ReactNode
  upgradeHref?: string
  /** Rendered instead of the upgrade prompt when the org isn't entitled
   *  (pass `null` to hide the feature entirely). */
  fallback?: React.ReactNode
}) {
  const { t } = useTranslation()
  const { hasFeature } = useOrg()

  if (!isCloudEdition()) return null
  if (hasFeature('aiAssist')) return <>{children}</>
  if (fallback !== undefined) return <>{fallback}</>

  return (
    <div
      style={{
        padding: '12px 14px',
        borderRadius: 10,
        border: '1px solid var(--border)',
        background: 'var(--panel)',
        fontSize: 13,
        color: 'var(--text-muted)',
      }}
    >
      {t('ai.gate.body')}{' '}
      <a href={upgradeHref} style={{ color: 'var(--primary)', fontWeight: 600 }}>
        {t('plan.upgrade')}
      </a>
    </div>
  )
}
