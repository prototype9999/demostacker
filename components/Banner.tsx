'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { usePathname } from 'next/navigation'
import ThemeToggle from './ThemeToggle'
import LanguageSelector from './LanguageSelector'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'

function initialsFrom(value: string): string {
  const parts = value.trim().split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'U'
}

export default function Banner() {
  const { t } = useTranslation()
  const pathname = usePathname()
  const { hasFeature, isSuperadmin } = useOrg()
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [initials, setInitials] = useState<string | null>(null)

  // The ROI Calculator is a per-organization feature; only show it when enabled.
  const tabs = [
    { label: t('tabs.studio'), href: '/studio' },
    ...(hasFeature('calculator') ? [{ label: t('tabs.calculator'), href: '/calculator' }] : []),
    { label: t('tabs.hub'), href: '/hub' },
  ]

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
      {/* Left — logo + name */}
      <Link href="/studio" className="flex items-center gap-2.5 z-10" style={{ textDecoration: 'none' }}>
        <Image
          src="/favicon.png"
          alt="DemoStacker"
          width={36}
          height={36}
          priority
          style={{ height: '36px', width: '36px', objectFit: 'contain', borderRadius: 8 }}
        />
        <span className="text-white font-semibold tracking-wide text-xl">DemoStacker</span>
      </Link>

      {/* Center — main section tabs (absolutely centered in header) */}
      <nav className="absolute left-1/2 -translate-x-1/2 flex items-center gap-1">
        {tabs.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(tab.href + '/')
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className="relative px-3 py-1 text-sm font-semibold transition-colors"
              style={{ color: active ? '#fff' : 'rgba(255,255,255,0.55)', textDecoration: 'none' }}
              onMouseEnter={(e) => { if (!active) e.currentTarget.style.color = '#fff' }}
              onMouseLeave={(e) => { if (!active) e.currentTarget.style.color = 'rgba(255,255,255,0.55)' }}
            >
              {tab.label}
              {active && (
                <span className="absolute -bottom-1.5 left-2 right-2 h-[2px] rounded-t" style={{ backgroundColor: '#FA7A05' }} />
              )}
            </Link>
          )
        })}
      </nav>

      {/* Right — language selector + theme toggle + fullscreen + account avatar */}
      <div className="flex items-center gap-3 z-10">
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
        {isSuperadmin && (
          <Link
            href="/admin"
            title={t('banner.admin')}
            className="text-xs font-semibold px-2 py-1 rounded transition-colors"
            style={{ color: 'rgba(255,255,255,0.55)', textDecoration: 'none' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff' }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.55)' }}
          >
            {t('banner.admin')}
          </Link>
        )}
        <Link
          href="/account"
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
