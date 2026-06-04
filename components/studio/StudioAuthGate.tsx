'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

// Shared auth gate for the Studio workspace. Mirrors the pattern used by the
// content manager: redirect to /login when Supabase is configured but the user
// is signed out; allow access (offline) when Supabase isn't configured at all.

interface StudioAuthValue {
  user: User | null
  /** True when Supabase is configured (cloud features like saving/sharing work). */
  online: boolean
}

const StudioAuthContext = createContext<StudioAuthValue>({ user: null, online: false })

export function useStudioAuth(): StudioAuthValue {
  return useContext(StudioAuthContext)
}

export default function StudioAuthGate({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) {
        router.push(`/login?redirect=${encodeURIComponent(pathname)}`)
      } else {
        setUser(user)
        setLoading(false)
      }
    })
  }, [router, pathname])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full" style={{ color: 'var(--text-muted)' }}>
        Checking authentication…
      </div>
    )
  }

  return (
    <StudioAuthContext.Provider value={{ user, online: !!supabase }}>
      {children}
    </StudioAuthContext.Provider>
  )
}
