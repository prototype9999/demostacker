'use client'

import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'

const LANGUAGES = [
  { code: 'en', label: 'EN', flag: '🇺🇸' },
  { code: 'ja', label: '日本語', flag: '🇯🇵' },
  { code: 'ko', label: '한국어', flag: '🇰🇷' },
  { code: 'es', label: 'ES', flag: '🇪🇸' },
  { code: 'fr', label: 'FR', flag: '🇫🇷' },
  { code: 'it', label: 'IT', flag: '🇮🇹' },
]

export default function LanguageSelector({ tone = 'onDark' }: { tone?: 'onDark' | 'onLight' }) {
  const { i18n, t } = useTranslation()
  const [current, setCurrent] = useState('en')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem('demostacker_language') ?? 'en'
    setCurrent(saved)
    setMounted(true)
  }, [])

  // Keep the first paint in English so it matches the server render.
  const label = mounted ? t('account.language') : 'Language'

  const change = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const lang = e.target.value
      i18n.changeLanguage(lang)
      localStorage.setItem('demostacker_language', lang)
      document.documentElement.lang = lang
      setCurrent(lang)
    },
    [i18n],
  )

  return (
    <select
      value={current}
      onChange={change}
      aria-label={label}
      title={label}
      className={
        tone === 'onLight'
          ? 'mkt-lang bg-transparent transition-colors text-xs rounded px-1 py-0.5 cursor-pointer'
          : 'bg-transparent text-white/50 hover:text-white/90 transition-colors text-xs rounded px-1 py-0.5 focus:outline-none cursor-pointer'
      }
      style={{ border: 'none', appearance: 'none', WebkitAppearance: 'none' }}
    >
      {LANGUAGES.map((l) => (
        <option key={l.code} value={l.code} style={{ background: '#14213D', color: '#fff' }}>
          {l.flag} {l.label}
        </option>
      ))}
    </select>
  )
}
