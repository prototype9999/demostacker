'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { useViewMode, type ViewMode } from '@/lib/view-mode-context'

// The single, context-sensitive second bar. It shows the sub-options for the
// active top-level section: view modes on the Hub, sub-pages in the Studio, and
// nothing elsewhere (e.g. the ROI Calculator).
export default function SubNav() {
  const pathname = usePathname()
  const { t } = useTranslation()
  const { viewMode, setViewMode, backToTilesHandler } = useViewMode()

  const isStudio = pathname === '/studio' || pathname.startsWith('/studio/')
  const isHub = pathname === '/hub' || pathname.startsWith('/hub/')

  const navStyle = {
    background: 'var(--surface)',
    borderBottom: '1px solid var(--border)',
    height: '40px',
  }
  const itemBase = 'px-3 py-1.5 text-sm font-medium rounded-md transition-colors'
  const itemStyle = (active: boolean) => ({
    color: active ? '#fff' : 'var(--text-muted)',
    background: active ? '#FA7A05' : 'transparent',
    textDecoration: 'none',
  })

  if (isStudio) {
    const items = [
      { href: '/studio/demos', label: t('studio.navDemos') },
      { href: '/studio/record', label: t('studio.navRecord') },
      { href: '/studio/content', label: t('studio.navContent') },
    ]
    return (
      <nav className="flex items-center gap-1 px-4" style={navStyle}>
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + '/')
          return (
            <Link key={item.href} href={item.href} className={itemBase} style={itemStyle(active)}>
              {item.label}
            </Link>
          )
        })}
      </nav>
    )
  }

  if (isHub) {
    const views: { mode: ViewMode; label: string }[] = [
      { mode: 'landing', label: t('hub.viewLanding') },
      { mode: 'menu', label: t('hub.viewMenu') },
      { mode: 'tiles', label: t('hub.viewGrid') },
    ]
    return (
      <nav className="flex items-center gap-1 px-4 no-select" style={navStyle}>
        {views.map((v) => (
          <button key={v.mode} onClick={() => setViewMode(v.mode)} className={itemBase} style={itemStyle(viewMode === v.mode)}>
            {v.label}
          </button>
        ))}
        {backToTilesHandler && (
          <button
            onClick={backToTilesHandler}
            className="ml-auto flex items-center gap-1.5 px-3 h-7 rounded-md text-xs font-semibold transition-all"
            style={{ backgroundColor: 'rgba(250, 122, 5,0.12)', color: '#FA7A05', border: '1px solid rgba(250, 122, 5,0.3)' }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(250, 122, 5,0.25)' }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'rgba(250, 122, 5,0.12)' }}
          >
            ‹ {t('hub.backToTiles')}
          </button>
        )}
      </nav>
    )
  }

  return null
}
