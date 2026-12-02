import { NextResponse } from 'next/server'
import {
  allowUnsignedMockWebhook,
  intervalFromSubscription,
  isStripeMockMode,
  parseBillingInterval,
  stripeForm,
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
    const paymentStatus = String(dataObject.payment_status || '')
    const meta = dataObject.metadata as
      | { seats?: string; billing_interval?: string }
      | undefined
    // Metadata is fallback only — prefer live subscription item fields below.
    const metaSeats = Number(meta?.seats || 0)
    const metaInterval = parseBillingInterval(meta?.billing_interval, 'month')

    const paidOk =
      paymentStatus === 'paid' ||
      paymentStatus === 'no_payment_required' ||
      // Local mock sessions may omit payment_status.
      (isStripeMockMode() && !paymentStatus)

    if (organizationId && subscriptionId && paidOk) {
      const { data: org } = await admin
        .from('organizations')
        .select('stripe_subscription_id, subscription_status')
        .eq('id', organizationId)
        .maybeSingle()

      const currentSub = org?.stripe_subscription_id || null

      // Never replace a different stored subscription via session metadata alone.
      if (!(currentSub && currentSub !== subscriptionId)) {
        // Always derive status / seats / interval from the live Stripe
        // subscription so a retried completed after a portal change cannot
        // restore stale Checkout metadata.
        let mapped: SubscriptionStatus | null = isStripeMockMode() ? 'active' : null
        let seats = metaSeats
        let billingInterval = metaInterval
        if (!isStripeMockMode()) {
          let sub: Record<string, unknown>
          try {
            sub = await stripeForm(`/subscriptions/${subscriptionId}`, {}, 'GET')
          } catch {
            // Transient retrieve failure — non-2xx so Stripe retries. A silent
            // 200 would leave the org unlinked (updated only matches stored ids).
            return NextResponse.json(
              { error: 'Failed to retrieve Stripe subscription; retry' },
              { status: 503 },
            )
          }
          const subStatus = String(sub.status || '')
          if (subStatus === 'active' || subStatus === 'trialing') {
            mapped = subStatus
          } else if (
            subStatus === 'past_due' ||
            subStatus === 'unpaid' ||
            subStatus === 'incomplete' ||
            subStatus === 'paused'
          ) {
            mapped = 'past_due'
          } else {
            // canceled / incomplete_expired / unknown terminal — intentional no-op
            mapped = null
          }

          const liveQty =
            Number(
              (sub.items as { data?: { quantity?: number }[] } | undefined)?.data?.[0]
                ?.quantity || 0,
            ) || 0
          if (liveQty > 0) seats = liveQty
          const liveInterval = intervalFromSubscription(sub)
          if (liveInterval) billingInterval = liveInterval
        }

        if (mapped) {
          await applyOrgEntitlements(admin, organizationId, {
            subscription_status: mapped,
            seat_limit: seats > 0 ? seats : undefined,
            billing_interval: billingInterval,
            stripe_customer_id: customerId || null,
            stripe_subscription_id: subscriptionId,
          })
        }
      }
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
    // Only true terminal ends clear the stored subscription id.
    const terminal =
      deleted || status === 'canceled' || status === 'incomplete_expired'

    const mapped: SubscriptionStatus = terminal
      ? 'canceled'
      : status === 'active' || status === 'trialing'
        ? status
        : // unpaid / incomplete / paused / past_due — keep linked for recovery
          'past_due'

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
      }
      return Array.from(ids)
    }

    for (const id of await findTargets()) {
      await applyOrgEntitlements(admin, id, {
        subscription_status: mapped,
        seat_limit: quantity > 0 ? quantity : undefined,
        billing_interval: billingInterval,
        // Clear only on terminal cancel/delete for this matching subscription.
        ...(terminal ? { stripe_subscription_id: null } : {}),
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
