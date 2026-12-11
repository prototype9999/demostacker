'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useTranslation } from 'react-i18next'
import { GITHUB_REPO_URL } from '@/lib/site'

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
    <select className="input pp-lang" value={lang} onChange={change} aria-label={t('publicShell.language')}>
      {LANGS.map((l) => (
        <option key={l.code} value={l.code}>{l.label}</option>
      ))}
    </select>
  )
}

/**
 * Chrome for the app's own public pages (/checkout, /whats-new), built on the
 * studio design system (.cs-app / .card / .btn). Not a marketing site — that
 * lives in a separate repo.
 */
export default function PublicPageShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="cs-app pp">
      <a href="#pp-main" className="pp-skip">{t('publicShell.skip')}</a>
      <header className="pp-bar">
        <Link href="/" className="pp-logo" aria-label={t('publicShell.home')}>
          <Image src="/favicon.png" alt="" width={28} height={28} priority />
          <span>DemoStacker</span>
        </Link>
        <span className="pp-spacer" />
        <LanguageSelect />
        <Link href="/studio/" className="btn btn-primary btn-sm">{t('publicShell.openApp')}</Link>
      </header>

      <main id="pp-main" className="pp-main">{children}</main>

      <footer className="pp-foot">
        <span>© {new Date().getFullYear()} DemoStacker</span>
        <span className="pp-foot-links">
          <a href="/help/">{t('publicShell.help')}</a>
          <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
        </span>
      </footer>
    </div>
  )
}
