'use client'

import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import type { Organization, OrgFeatures, ProfileRole } from '@/lib/org-types'
import { parseAvatar, type AvatarDescriptor } from '@/lib/avatars'
import { effectivePlan, trialDaysLeft, type EffectivePlan } from '@/lib/billing/entitlements'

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
  /** Signed-in user's display name (full_name) — drives the Banner avatar fallback. */
  fullName: string | null
  /** Signed-in user's job title — denormalized onto org-library submissions. */
  profileTitle: string | null
  /** Signed-in user's chosen avatar, shown app-wide (Banner) and on the profile page. */
  avatar: AvatarDescriptor | null
  /** Per-user "show Booth View in my main menu" preference (booth hub editor). */
  showBoothTab: boolean
  /** Re-read the profile (e.g. after the user edits their name/avatar on /account). */
  refreshProfile: () => void
  /** Owner sees every feature; otherwise respect the org's flags. */
  hasFeature: (key: keyof OrgFeatures) => boolean
  /** creator/admin tier (or owner): may create demos and see analytics. */
  canCreate: boolean
  /** admin tier (or owner): may manage teams and the Org Admin page. */
  canManageOrg: boolean
  /** Effective Cloud plan — `unlimited` for self-host / legacy orgs. */
  plan: EffectivePlan
  /** Whole days left on the self-serve trial (0 when not trialing). */
  trialDaysLeft: number
}

const OrgContext = createContext<OrgContextValue>({
  organization: null,
  features: {},
  role: null,
  isSuperadmin: false,
  loading: true,
  fullName: null,
  profileTitle: null,
  avatar: null,
  showBoothTab: true,
  refreshProfile: () => {},
  hasFeature: () => false,
  canCreate: false,
  canManageOrg: false,
  plan: 'unlimited',
  trialDaysLeft: 0,
})

export function useOrg(): OrgContextValue {
  return useContext(OrgContext)
}

export function OrgProvider({ children }: { children: ReactNode }) {
  const [organization, setOrganization] = useState<Organization | null>(null)
  const [role, setRole] = useState<ProfileRole | null>(null)
  const [isSuperadmin, setIsSuperadmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [fullName, setFullName] = useState<string | null>(null)
  const [profileTitle, setProfileTitle] = useState<string | null>(null)
  const [avatar, setAvatar] = useState<AvatarDescriptor | null>(null)
  const [showBoothTab, setShowBoothTab] = useState(true)
  // Bumped by refreshProfile() to re-run the loader against the current user.
  const [reloadKey, setReloadKey] = useState(0)
  const refreshProfile = useCallback(() => setReloadKey((k) => k + 1), [])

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
          setFullName(null)
          setProfileTitle(null)
          setAvatar(null)
          setShowBoothTab(true)
          setLoading(false)
        }
        return
      }
      let { data } = await supabase!
        .from('profiles')
        .select('role, is_superadmin, disabled, full_name, title, avatar, show_booth_tab, organizations(*)')
        .eq('id', uid)
        .single()
      if (!data) {
        // An app deploy can land before the show_booth_tab migration; PostgREST
        // then rejects the whole select over the unknown column. Retry without
        // it so role/org still load — the tab preference just defaults below.
        const retry = await supabase!
          .from('profiles')
          .select('role, is_superadmin, disabled, full_name, title, avatar, organizations(*)')
          .eq('id', uid)
          .single()
        data = retry.data as typeof data
      }
      if (cancelled) return
      // A disabled user is locked out: end the session immediately (the auth ban
      // already prevents re-login) and bounce to the sign-in screen.
      if (data?.disabled) {
        await supabase!.auth.signOut()
        if (typeof window !== 'undefined') window.location.href = '/login?disabled=1'
        return
      }
      const org = (data?.organizations ?? null) as Organization | null
      setOrganization(org)
      setRole((data?.role as ProfileRole) ?? null)
      setIsSuperadmin(!!data?.is_superadmin)
      setFullName((data?.full_name as string | null) ?? null)
      setProfileTitle((data?.title as string | null) ?? null)
      setAvatar(parseAvatar(data?.avatar))
      // Null/missing column (pre-migration database) keeps the tab visible.
      setShowBoothTab((data?.show_booth_tab as boolean | null) ?? true)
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
  }, [reloadKey])

  const features: OrgFeatures = organization?.features ?? {}
  const plan = effectivePlan(organization)
  const daysLeft = plan === 'trial' ? trialDaysLeft(organization?.trial_ends_at) : 0
  // Trial and paid Cloud plans include AI Assist; otherwise respect the org flag.
  const hasFeature = (key: keyof OrgFeatures) =>
    isSuperadmin || !!features[key] || (key === 'aiAssist' && (plan === 'trial' || plan === 'paid'))
  const canCreate = isSuperadmin || role === 'creator' || role === 'admin'
  const canManageOrg = isSuperadmin || role === 'admin'

  return (
    <OrgContext.Provider
      value={{ organization, features, role, isSuperadmin, loading, fullName, profileTitle, avatar, showBoothTab, refreshProfile, hasFeature, canCreate, canManageOrg, plan, trialDaysLeft: daysLeft }}
    >
      {children}
    </OrgContext.Provider>
  )
}
