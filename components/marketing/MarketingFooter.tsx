'use client'

import Link from 'next/link'
import { useTranslation } from 'react-i18next'

const LINKS = [
  { href: '/features/', key: 'marketing.nav.features' },
  { href: '/pricing/', key: 'marketing.nav.pricing' },
  { href: '/community/', key: 'marketing.nav.community' },
  { href: '/whats-new/', key: 'marketing.nav.whatsNew' },
  { href: '/help/', key: 'marketing.nav.help' },
  { href: '/privacy/', key: 'marketing.footer.privacy' },
] as const

export default function MarketingFooter() {
  const { t } = useTranslation()
  const year = new Date().getFullYear()

  return (
    <footer className="mkt-footer">
      <div className="mkt-footer-links">
        {LINKS.map(({ href, key }) => (
          <Link key={href} href={href}>{t(key)}</Link>
        ))}
      </div>
      {t('marketing.footer.rights', { year })}
    </footer>
  )
}
