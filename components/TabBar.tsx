'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { useViewMode } from '@/lib/view-mode-context'

export default function TabBar() {
  const pathname = usePathname()
  const { t } = useTranslation()
  const { backToTilesHandler } = useViewMode()

  const TABS = [
    { label: t('tabs.hub'), href: '/hub' },
    { label: t('tabs.calculator'), href: '/calculator' },
    { label: t('tabs.studio'), href: '/studio' },
  ]

  return (
    <nav
      className="flex items-center gap-1 px-4 no-select"
      style={{
        backgroundColor: 'var(--hub-bg)',
        borderBottom: '1px solid var(--hub-sidebar-border)',
        height: '36px',
      }}
    >
      {TABS.map((tab) => {
        const isActive = pathname === tab.href || pathname.startsWith(tab.href + '/')

        return (
          <Link
            key={tab.href}
            href={tab.href}
            className="relative px-3 py-1 text-sm font-medium rounded-sm transition-colors"
            style={{
              color: isActive ? '#FA7A05' : 'var(--text-muted)',
              textDecoration: 'none',
            }}
          >
            {tab.label}
            {isActive && (
              <span
                className="absolute bottom-0 left-0 right-0 h-[2px] rounded-t"
                style={{ backgroundColor: '#FA7A05' }}
              />
            )}
          </Link>
        )
      })}

      {/* Back to Tiles — appears in the right empty space when a tile is expanded */}
      {backToTilesHandler && (
        <button
          onClick={backToTilesHandler}
          className="ml-auto flex items-center gap-1.5 px-3 h-6 rounded text-xs font-semibold transition-all duration-150 focus:outline-none"
          style={{
            backgroundColor: 'rgba(250, 122, 5,0.12)',
            color: '#FA7A05',
            border: '1px solid rgba(250, 122, 5,0.3)',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(250, 122, 5,0.25)' }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'rgba(250, 122, 5,0.12)' }}
        >
          ‹ Tiles
        </button>
      )}
    </nav>
  )
}
