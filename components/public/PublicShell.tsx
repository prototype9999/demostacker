'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useTranslation } from 'react-i18next'
import { GITHUB_REPO_URL, SITE_URL } from '@/lib/site'

const LANGS = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'it', label: 'Italiano' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
]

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
    <select className="mkt-lang" value={lang} onChange={change} aria-label={t('publicShell.language')}>
      {LANGS.map((l) => (
        <option key={l.code} value={l.code}>{l.label}</option>
      ))}
    </select>
  )
}

/**
 * Light chrome for the app's public, signed-out-friendly pages (/checkout,
 * /whats-new). The marketing website itself lives in a separate repo.
 */
export default function PublicShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="mkt">
      <a href="#mkt-main" className="sr-only focus:not-sr-only">{t('publicShell.skip')}</a>
      <header className="mkt-nav">
        <div className="mkt-wrap mkt-nav-inner">
          <Link href="/" className="mkt-logo" aria-label={t('publicShell.home')}>
            <Image className="mkt-logo-light" src="/demostacker_logo.png" alt="DemoStacker" width={200} height={48} priority />
            <span className="mkt-logo-dark">
              <Image src="/favicon.png" alt="" width={30} height={30} />
              DemoStacker
            </span>
          </Link>
          <div className="mkt-nav-right" style={{ display: 'flex', marginLeft: 'auto' }}>
            <LanguageSelect />
            <Link href="/studio/" className="mkt-btn mkt-btn-primary mkt-btn-sm">{t('publicShell.openApp')}</Link>
          </div>
        </div>
      </header>

      <main id="mkt-main">{children}</main>

      <footer className="mkt-footer" style={{ padding: '28px 0', marginTop: 72 }}>
        <div className="mkt-wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 20, justifyContent: 'space-between', alignItems: 'center' }}>
          <span>© {new Date().getFullYear()} DemoStacker</span>
          <span style={{ display: 'flex', gap: 18 }}>
            <a href="/help/">{t('publicShell.help')}</a>
            <a href={SITE_URL} target="_blank" rel="noopener">{t('publicShell.website')}</a>
            <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
          </span>
        </div>
      </footer>
    </div>
  )
}
