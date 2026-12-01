'use client'

import { useTranslation } from 'react-i18next'
import { useOrg } from '@/lib/org-context'
import { hasPlugin } from '@/lib/plugins/registry'
import { isCloudEdition } from '@/lib/edition'

/**
 * Renders Cloud AI UI when the org has `aiAssist` and the private plugin is loaded.
 * Otherwise shows a short upgrade prompt on Cloud, or nothing in CE.
 */
export default function AiAssistGate({
  children,
  upgradeHref = '/pricing',
}: {
  children: React.ReactNode
  upgradeHref?: string
}) {
  const { t } = useTranslation()
  const { hasFeature } = useOrg()
  const entitled = hasFeature('aiAssist')
  const pluginReady = hasPlugin('aiAssist')

  if (entitled && pluginReady) return <>{children}</>

  if (!isCloudEdition()) return null

  return (
    <div
      style={{
        padding: '12px 14px',
        borderRadius: 10,
        border: '1px solid var(--border, #e5e7eb)',
        background: 'var(--surface, #fff)',
        fontSize: 13,
        color: 'var(--text-muted, #6b7280)',
      }}
    >
      {t('billing.aiAssistPrompt')}{' '}
      <a href={upgradeHref} style={{ color: 'var(--acc, #FA7A05)', fontWeight: 600 }}>
        {t('billing.viewPricing')}
      </a>
    </div>
  )
}
