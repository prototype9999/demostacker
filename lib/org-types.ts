// Multi-tenancy domain types. Manually maintained (consistent with lib/studio/types.ts).

/** Per-organization feature flags. Open-ended; `calculator` is the first one. */
export interface OrgFeatures {
  calculator?: boolean
  /** Org library: admin-curated folders + certified content on the Shared assets tab. */
  orgLibrary?: boolean
  /** Cloud-only: AI-powered assist (requires Cloud plugin + paid plan). */
  aiAssist?: boolean
  [key: string]: boolean | undefined
}

export type SubscriptionStatus = 'none' | 'trialing' | 'active' | 'past_due' | 'canceled'

/** Cloud seat billing cadence synced from Stripe. */
export type OrgBillingInterval = 'month' | 'year'

export interface Organization {
  id: string
  name: string
  join_code: string
  features: OrgFeatures
  seat_limit: number // 0 = unlimited license
  /** Stripe customer id when billed on DemoStacker Cloud. */
  stripe_customer_id?: string | null
  /** Stripe subscription id when billed on DemoStacker Cloud. */
  stripe_subscription_id?: string | null
  subscription_status?: SubscriptionStatus | null
  /** month | year when subscribed on Cloud; null if never billed. */
  billing_interval?: OrgBillingInterval | null
  created_at: string
}

/** Org-scoped tier. viewer = view/share only; creator = + create demos/analytics;
 *  admin = + manage teams and the org (users, roles, invites). */
export type ProfileRole = 'viewer' | 'creator' | 'admin'

export interface Profile {
  id: string
  organization_id: string | null
  email: string | null
  full_name: string | null
  company_name: string | null
  title: string | null
  /** jsonb AvatarDescriptor — see lib/avatars.ts (initials | art | photo). */
  avatar: unknown | null
  role: ProfileRole
  is_superadmin: boolean
  created_at: string
}

/** A row for the owner admin UI: a profile joined with its org name + seat usage. */
export interface OrgWithUsage extends Organization {
  member_count: number
}
