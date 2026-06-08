'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslation } from 'react-i18next'

// Sub-navigation for the Studio workspace (sits below the top TabBar).
// The profile/account entry point lives in the global top Banner.
export default function StudioNav() {
  const pathname = usePathname()
  const { t } = useTranslation()

  const items = [
    { href: '/studio/demos', label: t('studio.navDemos') },
    { href: '/studio/record', label: t('studio.navRecord') },
    { href: '/studio/content', label: t('studio.navContent') },
  ]

  return (
    <nav
      className="flex items-center gap-1 px-4"
      style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)', height: '40px' }}
    >
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(item.href + '/')
        return (
          <Link
            key={item.href}
            href={item.href}
            className="px-3 py-1.5 text-sm font-medium rounded-md transition-colors"
            style={{
              color: active ? '#fff' : 'var(--text-muted)',
              background: active ? '#FA7A05' : 'transparent',
              textDecoration: 'none',
            }}
          >
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}
