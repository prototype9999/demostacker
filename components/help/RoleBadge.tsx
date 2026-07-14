'use client'

import { useTranslation } from 'react-i18next'
import type { HelpRole } from '@/lib/help/types'

// One accent per audience, reusing the app's existing color recipes
// (orange = primary, teal = presenter surfaces, green = certified, indigo = hub/admin).
const STYLES: Record<HelpRole, { background: string; color: string }> = {
  creator: { background: 'var(--primary-soft)', color: 'var(--primary-ink)' },
  presenter: { background: 'var(--teal-soft)', color: 'var(--teal)' },
  certifier: { background: 'var(--green-soft)', color: 'var(--green)' },
  'org-admin': { background: 'var(--help-indigo-soft)', color: 'var(--help-indigo)' },
}

/** "org-admin" → t('help.roles.orgAdmin') */
export function roleLabelKey(role: HelpRole): string {
  return 'help.roles.' + role.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
}

export default function RoleBadge({ role }: { role: HelpRole }) {
  const { t } = useTranslation()
  return (
    <span
      style={{
        ...STYLES[role],
        fontSize: 10.5,
        fontWeight: 800,
        letterSpacing: '0.05em',
        textTransform: 'uppercase',
        padding: '2px 8px',
        borderRadius: 'var(--r-pill)',
        whiteSpace: 'nowrap',
      }}
    >
      {t(roleLabelKey(role))}
    </span>
  )
}
