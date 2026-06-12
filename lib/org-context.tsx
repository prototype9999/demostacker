'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import type { Organization, OrgFeatures, ProfileRole } from '@/lib/org-types'

// Loads the signed-in user's profile + organization once and exposes per-org
// feature gating to the authenticated app. Mirrors the StudioAuthGate pattern:
// when Supabase isn't configured we degrade gracefully (no org, nothing gated off
// for the owner). Real enforcement lives in RLS — this context drives the UI.

interface OrgContextValue {
  organization: Organization | null
  features: OrgFeatures
  role: ProfileRole | null
  isSuperadmin: boolean
  loading: boolean
  /** Owner sees every feature; otherwise respect the org's flags. */
  hasFeature: (key: keyof OrgFeatures) => boolean
}

const OrgContext = createContext<OrgContextValue>({
  organization: null,
  features: {},
  role: null,
  isSuperadmin: false,
  loading: true,
  hasFeature: () => false,
})

export function useOrg(): OrgContextValue {
  return useContext(OrgContext)
}

export function OrgProvider({ children }: { children: ReactNode }) {
  const [organization, setOrganization] = useState<Organization | null>(null)
  const [role, setRole] = useState<ProfileRole | null>(null)
  const [isSuperadmin, setIsSuperadmin] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }
    let cancelled = false

    const load = async (uid: string | undefined) => {
      if (!uid) {
        if (!cancelled) {
          setOrganization(null)
          setRole(null)
          setIsSuperadmin(false)
          setLoading(false)
        }
        return
      }
      const { data } = await supabase!
        .from('profiles')
        .select('role, is_superadmin, organizations(*)')
        .eq('id', uid)
        .single()
      if (cancelled) return
      const org = (data?.organizations ?? null) as Organization | null
      setOrganization(org)
      setRole((data?.role as ProfileRole) ?? null)
      setIsSuperadmin(!!data?.is_superadmin)
      setLoading(false)
    }

    supabase.auth.getUser().then(({ data }) => load(data.user?.id))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setLoading(true)
      load(session?.user?.id)
    })
    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [])

  const features: OrgFeatures = organization?.features ?? {}
  const hasFeature = (key: keyof OrgFeatures) => isSuperadmin || !!features[key]

  return (
    <OrgContext.Provider value={{ organization, features, role, isSuperadmin, loading, hasFeature }}>
      {children}
    </OrgContext.Provider>
  )
}
