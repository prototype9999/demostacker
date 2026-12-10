'use client'

import { useEffect } from 'react'
import { supabase } from '@/lib/supabase'

// `/` is the product's front door, not a marketing page (the website lives in a
// separate repo). Static export has no server redirects, so hop client-side:
// signed in → studio, otherwise → sign-in. Offline mode (no Supabase) → studio.
export default function RootRedirect() {
  useEffect(() => {
    const go = (path: string) => window.location.replace(path)
    if (!supabase) return go('/studio/')
    supabase.auth
      .getSession()
      .then(({ data }) => go(data.session ? '/studio/' : '/login/'))
      .catch(() => go('/login/'))
  }, [])
  return <div style={{ minHeight: '100vh', background: 'var(--bg)' }} />
}
