'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'

function initialsFrom(value: string): string {
  const parts = value.trim().split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'U'
}

// Sub-navigation for the Studio workspace (sits below the top TabBar).
export default function StudioNav() {
  const pathname = usePathname()
  const { t } = useTranslation()
  const { user } = useStudioAuth()

  const items = [
    { href: '/studio/demos', label: t('studio.navDemos') },
    { href: '/studio/record', label: t('studio.navRecord') },
    { href: '/studio/content', label: t('studio.navContent') },
  ]

  const accountActive = pathname === '/studio/account'
  const initials = initialsFrom(user?.email ?? 'User')

  return (
    <nav
      className="cs-app flex items-center gap-1 px-4"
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
              background: active ? 'var(--primary)' : 'transparent',
              textDecoration: 'none',
            }}
          >
            {item.label}
          </Link>
        )
      })}

      {/* Account entry point — profile / sign-out live here */}
      <Link
        href="/studio/account"
        title={t('account.title')}
        aria-label={t('account.title')}
        className="ml-auto flex items-center"
        style={{ textDecoration: 'none' }}
      >
        <span
          className="avatar"
          style={accountActive ? { boxShadow: '0 0 0 2px var(--primary-border)' } : undefined}
        >
          {initials}
        </span>
      </Link>
    </nav>
  )
}
