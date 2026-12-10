'use client'

import { useTranslation } from 'react-i18next'
import { useOrg } from '@/lib/org-context'

/**
 * Inline "upgrade to share more hubs" card. Shown when a Trial / Free Cloud org
 * tries to share a second hub externally (DB raises PLAN_HUB_LIMIT). Admins get a
 * checkout CTA; other members are told to ask their admin.
 */
export default function UpgradePrompt({ limit = 1 }: { limit?: number }) {
  const { t } = useTranslation()
  const { canManageOrg } = useOrg()
  return (
    <div
      role="status"
      style={{
        marginTop: 12,
        padding: '13px 15px',
        borderRadius: 'var(--r-md)',
        border: '1px solid var(--primary-border)',
        background: 'var(--primary-softer)',
      }}
    >
      <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>
        {t('plan.limit.title', { count: limit })}
      </div>
      <p style={{ margin: '4px 0 10px', fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
        {canManageOrg ? t('plan.limit.body') : t('plan.limit.bodyMember')}
      </p>
      {canManageOrg && (
        <a href="/checkout/" className="btn btn-primary btn-sm">
          {t('plan.upgrade')}
        </a>
      )}
    </div>
  )
}
