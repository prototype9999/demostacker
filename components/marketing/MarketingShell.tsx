'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { GITHUB_REPO_URL, SALES_EMAIL, SELF_HOST_GUIDE_URL } from '@/lib/marketing/site'
import { IconGithub, IconMenu, IconX } from './icons'

const LANGS = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'it', label: 'Italiano' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
]

const NAV = [
  { href: '/features/', key: 'features' },
  { href: '/pricing/', key: 'pricing' },
  { href: '/community/', key: 'community' },
  { href: '/whats-new/', key: 'whatsNew' },
  { href: '/about/', key: 'about' },
  { href: '/help/', key: 'help' },
] as const

function LanguageSelect() {
  const { t, i18n } = useTranslation()
  const [lang, setLang] = useState('en')
  useEffect(() => setLang(i18n.language?.slice(0, 2) || 'en'), [i18n.language])
  const change = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const next = e.target.value
      i18n.changeLanguage(next)
      localStorage.setItem('demostacker_language', next)
      document.documentElement.lang = next
      setLang(next)
    },
    [i18n],
  )
  return (
    <select className="mkt-lang" value={lang} onChange={change} aria-label={t('marketing.nav.language')}>
      {LANGS.map((l) => (
        <option key={l.code} value={l.code}>{l.label}</option>
      ))}
    </select>
  )
}

export default function MarketingShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  const pathname = usePathname() || '/'
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => setOpen(false), [pathname])

  const isActive = (href: string) => pathname === href || pathname === href.replace(/\/$/, '')

  const links = NAV.map((n) => (
    <Link key={n.href} href={n.href} className="mkt-nav-link" data-active={isActive(n.href)}>
      {t(`marketing.nav.${n.key}`)}
    </Link>
  ))

  return (
    <div className="mkt">
      <a href="#mkt-main" className="sr-only focus:not-sr-only">{t('marketing.nav.skip')}</a>
      <header className="mkt-nav" data-scrolled={scrolled}>
        <div className="mkt-wrap mkt-nav-inner">
          <Link href="/" className="mkt-logo" aria-label={t('marketing.nav.home')}>
            <Image className="mkt-logo-light" src="/demostacker_logo.png" alt="DemoStacker" width={200} height={48} priority />
            {/* The PNG wordmark is navy — on the dark theme use icon + text instead. */}
            <span className="mkt-logo-dark">
              <Image src="/favicon.png" alt="" width={30} height={30} />
              DemoStacker
            </span>
          </Link>
          <nav className="mkt-nav-links" aria-label={t('marketing.nav.primary')}>{links}</nav>
          <div className="mkt-nav-right">
            <LanguageSelect />
            <Link href="/login/" className="mkt-nav-link">{t('marketing.nav.signIn')}</Link>
            <Link href="/login/?mode=signup" className="mkt-btn mkt-btn-primary mkt-btn-sm">{t('marketing.nav.getStarted')}</Link>
          </div>
          <button
            type="button"
            className="mkt-menu-btn"
            aria-expanded={open}
            aria-controls="mkt-mobile-panel"
            aria-label={open ? t('marketing.nav.closeMenu') : t('marketing.nav.openMenu')}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <IconX /> : <IconMenu />}
          </button>
        </div>
        <div id="mkt-mobile-panel" className="mkt-mobile-panel" data-open={open}>
          {links}
          <div className="mkt-mobile-actions">
            <Link href="/login/?mode=signup" className="mkt-btn mkt-btn-primary mkt-btn-sm">{t('marketing.nav.getStarted')}</Link>
            <Link href="/login/" className="mkt-btn mkt-btn-ghost mkt-btn-sm">{t('marketing.nav.signIn')}</Link>
            <LanguageSelect />
          </div>
        </div>
      </header>

      <main id="mkt-main">{children}</main>

      <footer className="mkt-footer">
        <div className="mkt-wrap">
          <div className="mkt-footer-grid">
            <div className="mkt-footer-brand">
              <Link href="/" className="mkt-footer-logo">
                <Image src="/favicon.png" alt="" width={30} height={30} />
                DemoStacker
              </Link>
              <p>{t('marketing.footer.tagline')}</p>
              <a href={GITHUB_REPO_URL} className="mkt-footer-oss" target="_blank" rel="noopener noreferrer">
                <IconGithub size={15} /> {t('marketing.footer.openSource')}
              </a>
            </div>
            <div>
              <h4>{t('marketing.footer.product')}</h4>
              <ul>
                <li><Link href="/features/">{t('marketing.nav.features')}</Link></li>
                <li><Link href="/pricing/">{t('marketing.nav.pricing')}</Link></li>
                <li><Link href="/whats-new/">{t('marketing.nav.whatsNew')}</Link></li>
                <li><Link href="/login/">{t('marketing.nav.signIn')}</Link></li>
              </ul>
            </div>
            <div>
              <h4>{t('marketing.footer.resources')}</h4>
              <ul>
                <li><Link href="/help/">{t('marketing.footer.helpCenter')}</Link></li>
                <li><Link href="/community/">{t('marketing.nav.community')}</Link></li>
                <li><a href={SELF_HOST_GUIDE_URL} target="_blank" rel="noopener noreferrer">{t('marketing.footer.selfHost')}</a></li>
                <li><a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a></li>
              </ul>
            </div>
            <div>
              <h4>{t('marketing.footer.company')}</h4>
              <ul>
                <li><Link href="/about/">{t('marketing.nav.about')}</Link></li>
                <li><a href={`mailto:${SALES_EMAIL}`}>{t('marketing.footer.contact')}</a></li>
                <li><Link href="/privacy/">{t('marketing.footer.privacy')}</Link></li>
              </ul>
            </div>
          </div>
          <div className="mkt-footer-bottom">
            <span>{t('marketing.footer.copyright', { year: new Date().getFullYear() })}</span>
            <LanguageSelect />
          </div>
        </div>
      </footer>
    </div>
  )
}
