import type { SupabaseClient } from '@supabase/supabase-js'
import type { BillingInterval } from '@/lib/billing/constants'
import type { SubscriptionStatus } from '@/lib/org-types'

export type EntitlementPatch = {
  subscription_status: SubscriptionStatus
  seat_limit?: number
  billing_interval?: BillingInterval | null
  stripe_customer_id?: string | null
  stripe_subscription_id?: string | null
}

/** Merge AI Assist entitlement with subscription status and write org billing fields. */
export async function applyOrgEntitlements(
  admin: SupabaseClient,
  organizationId: string,
  patch: EntitlementPatch,
): Promise<void> {
  const { data: org } = await admin
    .from('organizations')
    .select('features')
    .eq('id', organizationId)
    .maybeSingle()

  const entitled =
    patch.subscription_status === 'active' || patch.subscription_status === 'trialing'
  const features = {
    ...((org?.features as Record<string, boolean> | null) || {}),
    aiAssist: entitled,
  }

  const update: Record<string, unknown> = {
    subscription_status: patch.subscription_status,
    features,
  }
  if (patch.seat_limit != null && patch.seat_limit > 0) update.seat_limit = patch.seat_limit
  if (patch.billing_interval !== undefined) update.billing_interval = patch.billing_interval
  if (patch.stripe_customer_id !== undefined) {
    update.stripe_customer_id = patch.stripe_customer_id
  }
  if (patch.stripe_subscription_id !== undefined) {
    update.stripe_subscription_id = patch.stripe_subscription_id
  }

  await admin.from('organizations').update(update).eq('id', organizationId)
}
