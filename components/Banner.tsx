'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { usePathname, useRouter } from 'next/navigation'
import ThemeToggle from './ThemeToggle'
import LanguageSelector from './LanguageSelector'
import SegmentedNav from './ui/SegmentedNav'
import Menu from './ui/Menu'
import NotificationBell from './collab/NotificationBell'
import SearchPalette from './search/SearchPalette'
import UserAvatar from './account/UserAvatar'
import PlanChip from './cloud/PlanChip'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'

function initialsFrom(value: string): string {
  const parts = value.trim().split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'U'
}

export default function Banner() {
  const { t } = useTranslation()
  const pathname = usePathname()
  const router = useRouter()
  const { isSuperadmin, canManageOrg, showBoothTab, fullName, avatar } = useOrg()
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [email, setEmail] = useState<string | null>(null)

  // The ROI Calculator lives inside Booth Mode landings now — no nav tab
  // (/calculator stays reachable by URL, still feature-gated). The Booth View
  // tab follows the per-user preference set in the booth hub editor.
  const tabs = [
    { key: '/studio', label: t('tabs.studio'), href: '/studio' },
    ...(showBoothTab ? [{ key: '/hub', label: t('tabs.hub'), href: '/hub' }] : []),
    ...(canManageOrg ? [{ key: '/org-admin', label: t('tabs.orgAdmin'), href: '/org-admin' }] : []),
  ]
  const activeTab = tabs.find((tab) => pathname === tab.href || pathname.startsWith(tab.href + '/'))?.key ?? ''

  // Keep the profile avatar in sync with the signed-in user (email backs the
  // initials fallback; the chosen avatar comes from the org context).
  useEffect(() => {
    if (!supabase) return
    const apply = (e: string | undefined | null) => setEmail(e ?? null)
    supabase.auth.getUser().then(({ data }) => apply(data.user?.email))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => apply(session?.user?.email))
    return () => sub.subscription.unsubscribe()
  }, [])

  // Prefer the display name for initials, falling back to the email local-part.
  const initials = fullName || email ? initialsFrom(fullName || email || '') : null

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
      className="banner-root relative flex items-center justify-between px-4 h-12 no-select"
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
        <span className="banner-wordmark text-white font-semibold tracking-wide text-xl">DemoStacker</span>
      </Link>

      {/* Mobile — the centered tab strip collapses into this menu (hidden on desktop).
          z-40: the banner's dropdowns must clear page chrome (editor .pvchrome is
          sticky z-10) while staying under scrims/toasts/modals (55+). */}
      <div className="banner-menu z-40">
        <Menu
          align="start"
          trigger={
            <button
              type="button"
              aria-label={t('banner.menu')}
              className="flex items-center justify-center text-white/80 hover:text-white transition-colors"
              style={{ width: 34, height: 34, borderRadius: 8, background: 'rgba(255,255,255,0.08)' }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
          }
          items={tabs.map((tab) => ({ label: tab.label, onSelect: () => router.push(tab.href) }))}
        />
      </div>

      {/* Center — main section tabs (absolutely centered on desktop; hidden on mobile) */}
      <nav className="banner-nav absolute left-1/2 -translate-x-1/2 flex items-center">
        <SegmentedNav size="sm" tone="dark" items={tabs} activeKey={activeTab} ariaLabel="DemoStacker" />
      </nav>

      {/* Right — language selector + theme toggle + fullscreen + account avatar.
          z-40 for the same reason as the mobile menu: popovers (notifications,
          language, avatar) must paint above the page's sticky chrome. */}
      <div className="banner-controls flex items-center gap-3 z-40">
        <PlanChip />
        <SearchPalette />
        <NotificationBell />
        <LanguageSelector />
        <ThemeToggle />
        {/* Help Center opens in its own tab so it never interrupts a demo */}
        <a
          href="/help/"
          target="_blank"
          rel="noopener"
          title={t('banner.help')}
          aria-label={t('banner.help')}
          className="text-white/50 hover:text-white/90 transition-colors p-1 rounded"
          style={{ lineHeight: 1 }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </a>
        <button
          onClick={toggleFullscreen}
          title={isFullscreen ? t('banner.exitFullscreen') : t('banner.enterFullscreen')}
          className="banner-hide-mobile text-white/50 hover:text-white/90 transition-colors p-1 rounded"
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
            className="flex items-center justify-center rounded-full text-white font-bold transition-transform hover:scale-105 overflow-hidden"
            style={{ width: 28, height: 28, fontSize: 11, background: 'linear-gradient(150deg, #FA7A05, #E86A00)' }}
          >
            {avatar || initials ? (
              <UserAvatar avatar={avatar} initials={initials ?? ''} size={28} />
            ) : (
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
