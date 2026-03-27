'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const TABS = [
  { label: 'DemoStacker', href: '/' },
  { label: 'ROI Calculator', href: '/calculator' },
]

export default function TabBar() {
  const pathname = usePathname()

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
        const isActive = tab.href === '/'
          ? pathname === '/' || pathname === ''
          : pathname.startsWith(tab.href)

        return (
          <Link
            key={tab.href}
            href={tab.href}
            className="relative px-3 py-1 text-sm font-medium rounded-sm transition-colors"
            style={{
              color: isActive ? '#C87530' : 'var(--text-muted)',
              textDecoration: 'none',
            }}
          >
            {tab.label}
            {isActive && (
              <span
                className="absolute bottom-0 left-0 right-0 h-[2px] rounded-t"
                style={{ backgroundColor: '#C87530' }}
              />
            )}
          </Link>
        )
      })}
    </nav>
  )
}
