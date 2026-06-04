'use client'

import { type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import TabBar from '@/components/TabBar'
import LandingScreen from '@/components/LandingScreen'
import { useViewMode } from '@/lib/view-mode-context'

export default function AppShell({ children }: { children: ReactNode }) {
  const { viewMode } = useViewMode()
  const pathname = usePathname()

  // The landing screen is a Hub-only concept. Other sections (Studio, Calculator)
  // must always render their own content, regardless of the persisted view mode.
  const isHub = pathname === '/hub' || pathname.startsWith('/hub/')

  if (isHub && viewMode === 'landing') {
    return (
      <div className="h-[calc(100vh-48px)]">
        <LandingScreen />
      </div>
    )
  }

  return (
    <>
      <TabBar />
      <main className="h-[calc(100vh-84px)]">
        {children}
      </main>
    </>
  )
}
