'use client'

import { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useTranslation } from 'react-i18next'

const LANGS = [
  { code: 'en', label: 'EN' },
  { code: 'es', label: 'ES' },
  { code: 'fr', label: 'FR' },
  { code: 'it', label: 'IT' },
  { code: 'ja', label: 'JA' },
  { code: 'ko', label: 'KO' },
]

const NAV = [
  { href: '/features/', key: 'marketing.nav.features' },
  { href: '/pricing/', key: 'marketing.nav.pricing' },
  { href: '/community/', key: 'marketing.nav.community' },
  { href: '/whats-new/', key: 'marketing.nav.whatsNew' },
  { href: '/help/', key: 'marketing.nav.help' },
] as const

function normalizePath(path: string | null): string {
  if (!path) return '/'
  return path.endsWith('/') ? path : `${path}/`
}

function MarketingLangSelect() {
  const { t, i18n } = useTranslation()
  const current = (i18n.language || 'en').slice(0, 2)

  return (
    <select
      className="mkt-lang"
      value={LANGS.some((l) => l.code === current) ? current : 'en'}
      aria-label={t('marketing.nav.language')}
      onChange={(e) => {
        const lang = e.target.value
        void i18n.changeLanguage(lang)
        localStorage.setItem('demostacker_language', lang)
        document.documentElement.lang = lang
      }}
    >
      {LANGS.map((l) => (
        <option key={l.code} value={l.code}>{l.label}</option>
      ))}
    </select>
  )
}

export default function MarketingNav() {
  const { t } = useTranslation()
  const pathname = normalizePath(usePathname())
  const [open, setOpen] = useState(false)

  const links = NAV.map(({ href, key }) => (
    <Link
      key={href}
      href={href}
      className="mkt-nav-link"
      data-active={pathname === href || pathname.startsWith(href) ? 'true' : 'false'}
      onClick={() => setOpen(false)}
    >
      {t(key)}
    </Link>
  ))

  return (
    <nav className="mkt-nav" aria-label={t('marketing.nav.primary')}>
      <div className="mkt-nav-inner">
        <Link href="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}>
          <Image
            src="/demostacker_logo.png"
            alt="DemoStacker"
            width={200}
            height={48}
            priority
            style={{ height: 40, width: 'auto' }}
          />
        </Link>

        <div className="mkt-nav-links mkt-nav-desktop">
          {links}
          <MarketingLangSelect />
          <Link href="/login/" className="mkt-nav-cta">{t('marketing.nav.signIn')}</Link>
        </div>

        <button
          type="button"
          className="mkt-menu-btn"
          aria-expanded={open}
          aria-label={open ? t('marketing.nav.closeMenu') : t('marketing.nav.menu')}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? '✕' : '☰'}
        </button>
      </div>

      <div className={`mkt-mobile-panel${open ? ' open' : ''}`}>
        {links}
        <div style={{ padding: '8px 12px' }}><MarketingLangSelect /></div>
        <Link href="/login/" className="mkt-nav-cta" onClick={() => setOpen(false)}>
          {t('marketing.nav.signIn')}
        </Link>
      </div>
    </nav>
  )
}
