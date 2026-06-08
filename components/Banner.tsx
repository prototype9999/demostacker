'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { usePathname } from 'next/navigation'
import ThemeToggle from './ThemeToggle'
import LanguageSelector from './LanguageSelector'
import { useViewMode } from '@/lib/view-mode-context'
import { supabase } from '@/lib/supabase'

function initialsFrom(value: string): string {
  const parts = value.trim().split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'U'
}

export default function Banner() {
  const { t } = useTranslation()
  const pathname = usePathname()
  const { viewMode, setViewMode } = useViewMode()
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [initials, setInitials] = useState<string | null>(null)

  const isHubPage = pathname === '/hub' || pathname.startsWith('/hub/')

  // Keep the profile avatar's initials in sync with the signed-in user.
  useEffect(() => {
    if (!supabase) return
    const apply = (email: string | undefined | null) => setInitials(email ? initialsFrom(email) : null)
    supabase.auth.getUser().then(({ data }) => apply(data.user?.email))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => apply(session?.user?.email))
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const toggleFullscreen = useCallback(async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen()
    } else {
      await document.exitFullscreen()
    }
  }, [])

  return (
    <header
      className="relative flex items-center justify-between px-4 h-12 no-select"
      style={{ backgroundColor: '#14213D' }}
    >
      {/* Left — logo */}
      <div className="flex items-center gap-3 z-10">
        <Image
          src="/favicon.png"
          alt="DemoStacker"
          width={36}
          height={36}
          priority
          style={{ height: '36px', width: '36px', objectFit: 'contain', borderRadius: 8 }}
        />
      </div>

      {/* Center — DemoStacker title (absolutely centered in header) */}
      <span
        className="absolute left-1/2 -translate-x-1/2 text-white font-semibold tracking-wide text-xl"
      >
        DemoStacker
      </span>

      {/* Right — view toggle (hub only) + language selector + theme toggle + fullscreen + admin link */}
      <div className="flex items-center gap-3 z-10">
        {isHubPage && (
          <div className="flex items-center gap-1">
            <button
              onClick={() => setViewMode('landing')}
              title="Landing View"
              className="w-7 h-7 rounded flex items-center justify-center transition-all duration-150 focus:outline-none"
              style={{
                backgroundColor: viewMode === 'landing' ? '#FA7A05' : 'transparent',
                color: viewMode === 'landing' ? '#fff' : 'rgba(255,255,255,0.5)',
              }}
              onMouseEnter={(e) => { if (viewMode !== 'landing') e.currentTarget.style.color = '#fff' }}
              onMouseLeave={(e) => { if (viewMode !== 'landing') e.currentTarget.style.color = 'rgba(255,255,255,0.5)' }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="3" width="20" height="14" rx="2"/>
                <line x1="8" y1="21" x2="16" y2="21"/>
                <line x1="12" y1="17" x2="12" y2="21"/>
              </svg>
            </button>
            <button
              onClick={() => setViewMode('menu')}
              title="Menu View"
              className="w-7 h-7 rounded flex items-center justify-center text-sm transition-all duration-150 focus:outline-none"
              style={{
                backgroundColor: viewMode === 'menu' ? '#FA7A05' : 'transparent',
                color: viewMode === 'menu' ? '#fff' : 'rgba(255,255,255,0.5)',
              }}
              onMouseEnter={(e) => { if (viewMode !== 'menu') e.currentTarget.style.color = '#fff' }}
              onMouseLeave={(e) => { if (viewMode !== 'menu') e.currentTarget.style.color = 'rgba(255,255,255,0.5)' }}
            >
              ☰
            </button>
            <button
              onClick={() => setViewMode('tiles')}
              title="Tiles View"
              className="w-7 h-7 rounded flex items-center justify-center text-sm transition-all duration-150 focus:outline-none"
              style={{
                backgroundColor: viewMode === 'tiles' ? '#FA7A05' : 'transparent',
                color: viewMode === 'tiles' ? '#fff' : 'rgba(255,255,255,0.5)',
              }}
              onMouseEnter={(e) => { if (viewMode !== 'tiles') e.currentTarget.style.color = '#fff' }}
              onMouseLeave={(e) => { if (viewMode !== 'tiles') e.currentTarget.style.color = 'rgba(255,255,255,0.5)' }}
            >
              ⊞
            </button>
          </div>
        )}
        <LanguageSelector />
        <ThemeToggle />
        <button
          onClick={toggleFullscreen}
          title={isFullscreen ? t('banner.exitFullscreen') : t('banner.enterFullscreen')}
          className="text-white/50 hover:text-white/90 transition-colors p-1 rounded"
          style={{ lineHeight: 1 }}
        >
          {isFullscreen ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="4 14 10 14 10 20"/>
              <polyline points="20 10 14 10 14 4"/>
              <line x1="10" y1="14" x2="3" y2="21"/>
              <line x1="21" y1="3" x2="14" y2="10"/>
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 3 21 3 21 9"/>
              <polyline points="9 21 3 21 3 15"/>
              <line x1="21" y1="3" x2="14" y2="10"/>
              <line x1="3" y1="21" x2="10" y2="14"/>
            </svg>
          )}
        </button>
        <Link
          href="/studio"
          className="text-white/40 text-xs hover:text-white/70 transition-colors px-2 py-1"
        >
          {t('banner.studio')}
        </Link>
        <Link
          href="/studio/account"
          title={t('banner.account')}
          aria-label={t('banner.account')}
          className="ml-1 flex items-center"
        >
          <span
            className="flex items-center justify-center rounded-full text-white font-bold transition-transform hover:scale-105"
            style={{ width: 28, height: 28, fontSize: 11, background: 'linear-gradient(150deg, #FA7A05, #E86A00)' }}
          >
            {initials ?? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
              </svg>
            )}
          </span>
        </Link>
      </div>
    </header>
  )
}
