'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import LanguageSelector from '@/components/LanguageSelector'
import ThemeToggle from '@/components/ThemeToggle'
import { GITHUB_REPO_URL } from '@/lib/help/content'

/**
 * The docs page's own 48px navy top bar (the Help Center is public and lives
 * outside the authenticated app shell). Mirrors components/Banner.tsx styling.
 */
export default function HelpHeader({ onToggleNav }: { onToggleNav: () => void }) {
  const { t } = useTranslation()

  return (
    <header
      className="sticky top-0 z-50 flex items-center justify-between px-4 h-12 no-select"
      style={{ backgroundColor: '#14213D' }}
    >
      <div className="flex items-center gap-2.5">
        {/* Mobile: opens the sidebar drawer (hidden on desktop via .help-hamburger) */}
        <button
          type="button"
          onClick={onToggleNav}
          aria-label={t('help.menu')}
          className="help-hamburger items-center justify-center text-white/80 hover:text-white transition-colors"
          style={{ width: 34, height: 34, borderRadius: 8, background: 'rgba(255,255,255,0.08)' }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>
        <Link href="/" className="flex items-center gap-2.5" style={{ textDecoration: 'none' }}>
          <Image
            src="/favicon.png"
            alt="DemoStacker"
            width={32}
            height={32}
            priority
            style={{ height: '32px', width: '32px', objectFit: 'contain', borderRadius: 8 }}
          />
          <span className="banner-wordmark text-white font-semibold tracking-wide text-lg">DemoStacker</span>
        </Link>
        <span
          style={{
            fontSize: 10,
            fontWeight: 800,
            letterSpacing: '0.09em',
            textTransform: 'uppercase',
            color: '#FFB066',
            background: 'rgba(250,122,5,0.22)',
            padding: '3px 9px',
            borderRadius: 999,
          }}
        >
          {t('help.badge')}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <LanguageSelector />
        <ThemeToggle />
        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          title={t('help.footer.github')}
          aria-label={t('help.footer.github')}
          className="text-white/50 hover:text-white/90 transition-colors p-1 rounded"
          style={{ lineHeight: 1 }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
          </svg>
        </a>
      </div>
    </header>
  )
}
