import { NextResponse } from 'next/server'
import {
  billingConfigured,
  getSeatPriceId,
  isStripeMockMode,
  parseBillingInterval,
  seatAmountForInterval,
  stripeForm,
  type BillingInterval,
} from '@/lib/billing/stripe-server'
import { requireBillingAdmin } from '@/lib/billing/require-billing-admin'
import { getServiceSupabase } from '@/lib/billing/supabase-admin'
import { applyOrgEntitlements } from '@/lib/billing/apply-entitlements'

/**
 * POST { organizationId, seats, interval, customerEmail, successUrl, cancelUrl }
 * Creates a Stripe Checkout session for seat subscriptions (monthly or yearly).
 * Requires Authorization: Bearer <supabase access token> of an org admin / superadmin.
 * Seat limits are applied only by the Stripe webhook after payment — not here
 * (except STRIPE_BILLING_MODE=mock, which applies entitlements immediately).
 */
export async function POST(req: Request) {
  if (!billingConfigured()) {
    return NextResponse.json(
      { error: 'Billing is only available on DemoStacker Cloud.' },
      { status: 503 },
    )
  }

  const body = await req.json().catch(() => null) as {
    organizationId?: string
    seats?: number
    interval?: BillingInterval
    customerEmail?: string
    successUrl?: string
    cancelUrl?: string
  } | null

  const organizationId = body?.organizationId
  const seats = Math.max(1, Math.min(500, Number(body?.seats) || 1))
  const interval = parseBillingInterval(body?.interval, 'month')
  const priceId = getSeatPriceId(interval)
  const unitAmountUsd = seatAmountForInterval(interval)

  if (!organizationId) {
    return NextResponse.json({ error: 'organizationId required' }, { status: 400 })
  }
  if (!isStripeMockMode() && !priceId) {
    return NextResponse.json(
      {
        error:
          interval === 'year'
            ? 'STRIPE_SEAT_PRICE_ID_YEARLY required'
            : 'STRIPE_SEAT_PRICE_ID required',
      },
      { status: 400 },
    )
  }

  const auth = await requireBillingAdmin(req, organizationId)
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const admin = getServiceSupabase()
  let existingCustomerId: string | null = null
  if (admin) {
    const { data: org } = await admin
      .from('organizations')
      .select('stripe_customer_id, stripe_subscription_id, subscription_status')
      .eq('id', organizationId)
      .maybeSingle()
    existingCustomerId = org?.stripe_customer_id || null
    const status = org?.subscription_status
    const hasLiveSub = !!org?.stripe_subscription_id
    // Block new Checkout while a subscription is still live (incl. past_due).
    // Canceled orgs (subscription id cleared) may start Checkout again.
    if (
      hasLiveSub &&
      (status === 'active' || status === 'trialing' || status === 'past_due')
    ) {
      return NextResponse.json(
        {
          error:
            'This organization already has a Cloud subscription. Use Manage billing to change seats or plan.',
          code: 'already_subscribed',
        },
        { status: 409 },
      )
    }
  }

  const origin = new URL(req.url).origin
  const successUrl = body?.successUrl || `${origin}/pricing?checkout=success&interval=${interval}`
  const cancelUrl = body?.cancelUrl || `${origin}/pricing?checkout=cancel`
  const customerEmail = body?.customerEmail || auth.email || undefined

  if (isStripeMockMode()) {
    const mockCustomer =
      existingCustomerId && existingCustomerId.startsWith('cus_mock_')
        ? existingCustomerId
        : `cus_mock_${organizationId.slice(0, 8)}`
    const mockSub = `sub_mock_${organizationId.slice(0, 8)}_${interval}`
    if (admin) {
      await applyOrgEntitlements(admin, organizationId, {
        subscription_status: 'active',
        seat_limit: seats,
        billing_interval: interval,
        stripe_customer_id: mockCustomer,
        stripe_subscription_id: mockSub,
      })
    }
    const url = new URL(successUrl)
    url.searchParams.set('mock', '1')
    url.searchParams.set('seats', String(seats))
    return NextResponse.json({
      url: url.toString(),
      id: `cs_mock_${Date.now()}`,
      unitAmountUsd,
      interval,
      mock: true,
    })
  }

  const session = await stripeForm('/checkout/sessions', {
    mode: 'subscription',
    'line_items[0][price]': priceId!,
    'line_items[0][quantity]': seats,
    success_url: successUrl,
    cancel_url: cancelUrl,
    client_reference_id: organizationId,
    'metadata[organization_id]': organizationId,
    'metadata[seats]': String(seats),
    'metadata[billing_interval]': interval,
    'subscription_data[metadata][organization_id]': organizationId,
    'subscription_data[metadata][billing_interval]': interval,
    // Reuse the Stripe Customer on resubscribe so payment methods stay attached.
    ...(existingCustomerId
      ? { customer: existingCustomerId }
      : customerEmail
        ? { customer_email: customerEmail }
        : {}),
  })

  return NextResponse.json({
    url: session.url,
    id: session.id,
    unitAmountUsd,
    interval,
  })
}
