import type { SupabaseClient } from '@supabase/supabase-js'
import type { Organization } from '@/lib/org-types'

/**
 * Freemium entitlements (DemoStacker Cloud).
 *
 * The stored `organizations.plan` defaults to `unlimited`, so self-hosted installs,
 * forks and every org created by a company code are never limited. Only the Cloud
 * self-serve signup creates `free` orgs. Mirrors `public.org_effective_plan` in
 * supabase/migrations/20261210000001_freemium_plans.sql — the DB is the real gate;
 * this drives the UI.
 */
export type EffectivePlan = 'unlimited' | 'paid' | 'trial' | 'free'

const PAID_STATUSES = new Set(['active', 'trialing', 'past_due'])

export function effectivePlan(
  org: Pick<Organization, 'plan' | 'subscription_status' | 'trial_ends_at'> | null | undefined,
  now: number = Date.now(),
): EffectivePlan {
  if (!org || !org.plan || org.plan === 'unlimited') return 'unlimited'
  if (org.plan === 'paid' && PAID_STATUSES.has(org.subscription_status || 'none')) return 'paid'
  if (org.trial_ends_at && new Date(org.trial_ends_at).getTime() > now) return 'trial'
  return 'free'
}

/** Whole days left in the trial, rounded up (0 when not on trial). */
export function trialDaysLeft(trialEndsAt: string | null | undefined, now: number = Date.now()): number {
  if (!trialEndsAt) return 0
  const ms = new Date(trialEndsAt).getTime() - now
  return ms > 0 ? Math.ceil(ms / 86_400_000) : 0
}

/** Plans that carry the externally-shared hub limit. */
export function isLimitedPlan(plan: EffectivePlan): boolean {
  return plan === 'trial' || plan === 'free'
}

export interface Entitlements {
  plan: EffectivePlan
  trialEndsAt: string | null
  /** Null = unlimited. */
  sharedHubLimit: number | null
  sharedHubsUsed: number
  ai: boolean
  brandingRequired: boolean
}

/** Server-computed entitlements for the caller's org. Null when the RPC is missing
 *  (pre-migration database) — callers treat that as unlimited. */
export async function fetchEntitlements(client: SupabaseClient | null): Promise<Entitlements | null> {
  if (!client) return null
  const { data, error } = await client.rpc('my_entitlements')
  if (error || !data) return null
  const d = data as Record<string, unknown>
  return {
    plan: (d.plan as EffectivePlan) || 'unlimited',
    trialEndsAt: (d.trial_ends_at as string | null) ?? null,
    sharedHubLimit: typeof d.shared_hub_limit === 'number' ? d.shared_hub_limit : null,
    sharedHubsUsed: Number(d.shared_hubs_used) || 0,
    ai: !!d.ai,
    brandingRequired: !!d.branding_required,
  }
}

/** Raised by the DB trigger when a trial/free org shares a 2nd hub externally. */
export class PlanHubLimitError extends Error {
  constructor() {
    super('plan-hub-limit')
    this.name = 'PlanHubLimitError'
  }
}

export function isPlanHubLimitError(err: unknown): boolean {
  if (err instanceof PlanHubLimitError) return true
  const msg = (err as { message?: string } | null)?.message || ''
  return msg.includes('PLAN_HUB_LIMIT')
}
