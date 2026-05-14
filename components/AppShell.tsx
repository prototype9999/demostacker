'use client'

import { type ReactNode } from 'react'
import TabBar from '@/components/TabBar'
import LandingScreen from '@/components/LandingScreen'
import { useViewMode } from '@/lib/view-mode-context'

export default function AppShell({ children }: { children: ReactNode }) {
  const { viewMode } = useViewMode()

  if (viewMode === 'landing') {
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
