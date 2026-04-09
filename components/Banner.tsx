'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import ThemeToggle from './ThemeToggle'
import LanguageSelector from './LanguageSelector'

export default function Banner() {
  const { t } = useTranslation()
  const [isFullscreen, setIsFullscreen] = useState(false)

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
          src="/strategy-logo.svg"
          alt="Strategy"
          width={36}
          height={36}
          priority
          style={{ height: '36px', width: '36px', objectFit: 'contain' }}
        />
      </div>

      {/* Center — DemoStacker title (absolutely centered in header) */}
      <span
        className="absolute left-1/2 -translate-x-1/2 text-white font-semibold tracking-wide text-xl"
      >
        DemoStacker
      </span>

      {/* Right — language selector + theme toggle + fullscreen + admin link */}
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
        <Link
          href="/admin"
          className="text-white/40 text-xs hover:text-white/70 transition-colors px-2 py-1"
        >
          {t('banner.admin')}
        </Link>
      </div>
    </header>
  )
}
