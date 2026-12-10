'use client'

import { useEffect, useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import i18n from '@/lib/i18n'

// The marketing pages are statically prerendered (for SEO) in English, but
// lib/i18n initializes in the visitor's saved language — so hydrating with it
// mismatches the server HTML (React #418/#425). Hydrate with an English-pinned
// clone (shares the same resource store), then hand over to the real instance
// once mounted. useTranslation caches its `t`, so the hand-over remounts the
// subtree (keyed) — only for non-English visitors; English pays nothing.
const ssrI18n = i18n.cloneInstance({ lng: 'en' })

export default function HydrationSafeI18n({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const live = mounted || (i18n.language || 'en').startsWith('en')
  return (
    <I18nextProvider key={live ? 'live' : 'ssr'} i18n={live ? i18n : ssrI18n}>
      {children}
    </I18nextProvider>
  )
}
