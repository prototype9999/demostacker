'use client'

import { usePathname } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { useViewMode, type ViewMode } from '@/lib/view-mode-context'
import { useOrg } from '@/lib/org-context'
import SegmentedNav from '@/components/ui/SegmentedNav'

// The single, context-sensitive second bar. It shows the sub-options for the
// active top-level section: view modes on the Hub, sub-pages in the Studio, and
// nothing elsewhere (e.g. the ROI Calculator).
export default function SubNav() {
  const pathname = usePathname()
  const { t } = useTranslation()
  const { viewMode, setViewMode } = useViewMode()
  const { canCreate } = useOrg()

  const isStudio = pathname === '/studio' || pathname.startsWith('/studio/')
  const isHub = pathname === '/hub' || pathname.startsWith('/hub/')

  const navStyle = {
    background: 'var(--surface)',
    borderBottom: '1px solid var(--border)',
    height: '48px',
  }

  if (isStudio) {
    // Per tier: viewers get only Content + Analytics; creators/admins (canCreate)
    // additionally get Demos, Record, Brand and the Teams tab (Teams management
    // itself stays admin-gated inside the page).
    const items = [
      ...(canCreate ? [{ key: '/studio/demos', href: '/studio/demos', label: t('studio.navDemos') }] : []),
      ...(canCreate ? [{ key: '/studio/record', href: '/studio/record', label: t('studio.navRecord') }] : []),
      { key: '/studio/content', href: '/studio/content', label: t('studio.navContent') },
      { key: '/studio/analytics', href: '/studio/analytics', label: t('studio.navAnalytics') },
      ...(canCreate ? [{ key: '/studio/brand', href: '/studio/brand', label: t('studio.navBrand') }] : []),
      ...(canCreate ? [{ key: '/studio/teams', href: '/studio/teams', label: t('studio.navTeams') }] : []),
    ]
    const activeKey = items.find((i) => pathname === i.href || pathname.startsWith(i.href + '/'))?.key ?? ''
    return (
      <nav className="subnav-bar flex items-center gap-3 px-4" style={navStyle}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>
          {t('studio.sectionLabel')}
        </span>
        <SegmentedNav size="sm" items={items} activeKey={activeKey} ariaLabel={t('tabs.studio')} />
      </nav>
    )
  }

  if (isHub) {
    const views: { mode: ViewMode; label: string }[] = [
      { mode: 'landing', label: t('hub.viewLanding') },
      { mode: 'menu', label: t('hub.viewMenu') },
    ]
    return (
      <nav className="subnav-bar flex items-center px-4 no-select" style={navStyle}>
        <SegmentedNav
          size="sm"
          activeKey={viewMode}
          items={views.map((v) => ({ key: v.mode, label: v.label, onSelect: () => setViewMode(v.mode) }))}
        />
      </nav>
    )
  }

  return null
}
