'use client'

import { usePathname } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { useViewMode, type ViewMode } from '@/lib/view-mode-context'
import SegmentedNav from '@/components/ui/SegmentedNav'

// The Hub's second bar (landing vs menu). Studio navigation lives in StudioRail.
export default function SubNav() {
  const pathname = usePathname()
  const { t } = useTranslation()
  const { viewMode, setViewMode } = useViewMode()

  const isHub = pathname === '/hub' || pathname.startsWith('/hub/')

  const navStyle = {
    background: 'var(--surface)',
    borderBottom: '1px solid var(--border)',
    height: '48px',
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
