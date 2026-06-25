'use client'

import { type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import SubNav from '@/components/SubNav'
import LandingScreen from '@/components/LandingScreen'
import { useViewMode } from '@/lib/view-mode-context'

export default function AppShell({ children }: { children: ReactNode }) {
  const { viewMode } = useViewMode()
  const pathname = usePathname()

  // The landing screen is a Hub-only concept. Other sections (Studio, Calculator)
  // must always render their own content, regardless of the persisted view mode.
  const isHub = pathname === '/hub' || pathname.startsWith('/hub/')
  const isStudio = pathname === '/studio' || pathname.startsWith('/studio/')

  if (isHub && viewMode === 'landing') {
    return (
      <div className="h-[calc(100dvh-48px)]">
        <LandingScreen />
      </div>
    )
  }

  // Hub and Studio show the contextual second bar (40px); other sections don't.
  const hasSub = isHub || isStudio

  return (
    <>
      <SubNav />
      <main className={hasSub ? 'h-[calc(100dvh-96px)]' : 'h-[calc(100dvh-48px)]'}>
        {children}
      </main>
    </>
  )
}
