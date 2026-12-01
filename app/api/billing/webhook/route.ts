import { NextResponse } from 'next/server'
import {
  allowUnsignedMockWebhook,
  intervalFromSubscription,
  parseBillingInterval,
  verifyStripeWebhook,
} from '@/lib/billing/stripe-server'
import { getServiceSupabase } from '@/lib/billing/supabase-admin'
import { applyOrgEntitlements } from '@/lib/billing/apply-entitlements'
import type { SubscriptionStatus } from '@/lib/org-types'

/**
 * Stripe webhook — keeps organizations.seat_limit + subscription_status +
 * billing_interval in sync. Configure endpoint: /api/billing/webhook
 *
 * Events: checkout.session.completed, customer.subscription.updated|deleted,
 * invoice.payment_failed.
 *
 * Unsigned JSON is local-mock only (never on Vercel / production). When
 * STRIPE_WEBHOOK_SECRET is set, signatures are always required.
 */
export async function POST(req: Request) {
  const rawBody = await req.text()
  const signature = req.headers.get('stripe-signature')

  let event: Record<string, unknown>
  if (allowUnsignedMockWebhook() && !signature) {
    try {
      event = JSON.parse(rawBody) as Record<string, unknown>
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
    }
  } else {
    try {
      event = await verifyStripeWebhook(rawBody, signature)
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Invalid signature' },
        { status: 400 },
      )
    }
  }

  const admin = getServiceSupabase()
  if (!admin) {
    return NextResponse.json({ error: 'SUPABASE_SERVICE_ROLE_KEY missing' }, { status: 503 })
  }

  const type = String(event.type || '')
  const dataObject = (event.data as { object?: Record<string, unknown> } | undefined)?.object || {}

  if (type === 'checkout.session.completed') {
    const organizationId = String(
      dataObject.client_reference_id ||
        (dataObject.metadata as { organization_id?: string } | undefined)?.organization_id ||
        '',
    )
    const customerId = String(dataObject.customer || '')
    const subscriptionId = String(dataObject.subscription || '')
    const meta = dataObject.metadata as
      | { seats?: string; billing_interval?: string }
      | undefined
    const seats = Number(meta?.seats || 0)
    const billingInterval = parseBillingInterval(meta?.billing_interval, 'month')

    if (organizationId) {
      await applyOrgEntitlements(admin, organizationId, {
        subscription_status: 'active',
        seat_limit: seats > 0 ? seats : undefined,
        billing_interval: billingInterval,
        stripe_customer_id: customerId || null,
        stripe_subscription_id: subscriptionId || null,
      })
    }
  }

  if (
    type === 'customer.subscription.updated' ||
    type === 'customer.subscription.deleted'
  ) {
    const subscriptionId = String(dataObject.id || '')
    const status = String(dataObject.status || 'canceled')
    const quantity =
      Number(
        (dataObject.items as { data?: { quantity?: number }[] } | undefined)?.data?.[0]
          ?.quantity || 0,
      ) || 0
    const organizationId = String(
      (dataObject.metadata as { organization_id?: string } | undefined)?.organization_id || '',
    )
    const billingInterval = intervalFromSubscription(dataObject)
    const deleted = type === 'customer.subscription.deleted'

    const mapped: SubscriptionStatus = deleted
      ? 'canceled'
      : status === 'active' || status === 'trialing'
        ? status
        : status === 'past_due'
          ? 'past_due'
          : 'canceled'

    // Only touch orgs whose *current* stripe_subscription_id matches this
    // event. Metadata organization_id alone is not enough — a delayed
    // deleted/updated for an old sub must not wipe a newer resubscribe.
    const findTargets = async (): Promise<string[]> => {
      if (!subscriptionId) return []
      const bySub = await admin
        .from('organizations')
        .select('id')
        .eq('stripe_subscription_id', subscriptionId)
      const ids = new Set((bySub.data || []).map((r) => r.id as string))

      if (organizationId) {
        const { data: org } = await admin
          .from('organizations')
          .select('id, stripe_subscription_id')
          .eq('id', organizationId)
          .maybeSingle()
        if (org && org.stripe_subscription_id === subscriptionId) {
          ids.add(org.id as string)
        }
        // Delayed cancel after we already cleared the id: no-op (do not
        // re-apply canceled onto a null/mismatched current subscription).
      }
      return [...ids]
    }

    const clearSubId = deleted || mapped === 'canceled'
    for (const id of await findTargets()) {
      await applyOrgEntitlements(admin, id, {
        subscription_status: mapped,
        seat_limit: quantity > 0 ? quantity : undefined,
        billing_interval: billingInterval,
        // Clear only the matching current subscription id (findTargets
        // already ensured equality). Keep stripe_customer_id for resubscribe.
        ...(clearSubId ? { stripe_subscription_id: null } : {}),
      })
    }
  }

  if (type === 'invoice.payment_failed') {
    const subscriptionId = String(dataObject.subscription || '')
    const customerId = String(dataObject.customer || '')
    let candidates: { id: string; subscription_status: string | null; stripe_subscription_id: string | null }[] =
      []
    if (subscriptionId) {
      const { data: rows } = await admin
        .from('organizations')
        .select('id, subscription_status, stripe_subscription_id')
        .eq('stripe_subscription_id', subscriptionId)
      candidates = rows || []
    } else if (customerId) {
      const { data: rows } = await admin
        .from('organizations')
        .select('id, subscription_status, stripe_subscription_id')
        .eq('stripe_customer_id', customerId)
      candidates = rows || []
    }
    for (const row of candidates) {
      const status = row.subscription_status
      // Ignore failures for orgs that already canceled/ended — do not block
      // a later Checkout by flipping them back to past_due.
      if (status === 'canceled' || status === 'none' || !row.stripe_subscription_id) continue
      if (status !== 'active' && status !== 'trialing' && status !== 'past_due') continue
      await applyOrgEntitlements(admin, row.id, { subscription_status: 'past_due' })
    }
  }

  return NextResponse.json({ received: true })
}
