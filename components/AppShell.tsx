'use client'

import { type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import SubNav from '@/components/SubNav'
import { useViewMode } from '@/lib/view-mode-context'
import JoinRequestGate from '@/components/cloud/JoinRequestGate'

export default function AppShell({ children }: { children: ReactNode }) {
  const { viewMode } = useViewMode()
  const pathname = usePathname()

  // The landing screen is a Hub-only concept. Other sections (Studio, Calculator)
  // must always render their own content, regardless of the persisted view mode.
  const isHub = pathname === '/hub' || pathname.startsWith('/hub/')

  if (isHub && viewMode === 'landing') {
    // Landing (attract) mode strips the sub-bar and hands the hub page the
    // full frame — the page decides what "landing" shows (the classic attract
    // screen, or a booth hub's own landing).
    return <div className="app-main relative h-[calc(100dvh-48px)]">{children}</div>
  }

  // Hub keeps the contextual second bar (40px). Studio uses its own side rail,
  // so it sits directly under the banner.
  const hasSub = isHub

  return (
    <>
      <SubNav />
      <main className={`app-main ${hasSub ? 'h-[calc(100dvh-96px)]' : 'h-[calc(100dvh-48px)]'}`}>
        <JoinRequestGate>{children}</JoinRequestGate>
      </main>
    </>
  )
}
