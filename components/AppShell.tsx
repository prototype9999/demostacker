'use client'

import { type ReactNode, useEffect, useState } from 'react'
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

  // Booth (kiosk) mode: /hub?booth=1 hides the app chrome, shows the live stack
  // (never the landing screen), and enters fullscreen on the first interaction.
  const [booth, setBooth] = useState(false)
  useEffect(() => {
    const isBooth = isHub && new URLSearchParams(window.location.search).get('booth') === '1'
    setBooth(isBooth)
    if (!isBooth) return
    document.body.classList.add('booth-mode')
    const enterFs = () => {
      document.documentElement.requestFullscreen?.().catch(() => {})
      window.removeEventListener('pointerdown', enterFs)
      window.removeEventListener('keydown', enterFs)
    }
    window.addEventListener('pointerdown', enterFs)
    window.addEventListener('keydown', enterFs)
    return () => {
      document.body.classList.remove('booth-mode')
      window.removeEventListener('pointerdown', enterFs)
      window.removeEventListener('keydown', enterFs)
    }
  }, [isHub])

  if (isHub && viewMode === 'landing' && !booth) {
    return (
      <div className="h-[calc(100vh-48px)]">
        <LandingScreen />
      </div>
    )
  }

  // Hub and Studio show the contextual second bar (40px); other sections don't.
  const hasSub = isHub || isStudio

  return (
    <>
      <SubNav />
      <main className={`app-main ${hasSub ? 'h-[calc(100vh-88px)]' : 'h-[calc(100vh-48px)]'}`}>
        {children}
      </main>
    </>
  )
}
