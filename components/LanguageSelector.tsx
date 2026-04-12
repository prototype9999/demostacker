'use client'

import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'

const LANGUAGES = [
  { code: 'en', label: 'EN' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'es', label: 'ES' },
  { code: 'fr', label: 'FR' },
  { code: 'it', label: 'IT' },
]

export default function LanguageSelector() {
  const { i18n } = useTranslation()
  const [current, setCurrent] = useState('en')

  useEffect(() => {
    const saved = localStorage.getItem('demostacker_language') ?? 'en'
    setCurrent(saved)
  }, [])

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
      title="Select language"
      className="bg-transparent text-white/50 hover:text-white/90 transition-colors text-xs rounded px-1 py-0.5 focus:outline-none cursor-pointer"
      style={{ border: 'none', appearance: 'none', WebkitAppearance: 'none' }}
    >
      {LANGUAGES.map((l) => (
        <option key={l.code} value={l.code} style={{ background: '#14213D', color: '#fff' }}>
          {l.label}
        </option>
      ))}
    </select>
  )
}
