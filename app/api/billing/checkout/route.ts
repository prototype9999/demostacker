import { NextResponse } from 'next/server'
import { billingConfigured, getSeatPriceId, stripeForm, SEAT_UNIT_AMOUNT_USD } from '@/lib/billing/stripe-server'
import { requireBillingAdmin } from '@/lib/billing/require-billing-admin'
import { sameOriginUrl } from '@/lib/billing/same-origin'

/**
 * POST { organizationId, seats, customerEmail, successUrl, cancelUrl }
 * Creates a Stripe Checkout session for $10/seat/month.
 * Requires Authorization: Bearer <supabase access token> of an org admin / superadmin.
 * Seat limits are applied only by the Stripe webhook after payment — not here.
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
    customerEmail?: string
    successUrl?: string
    cancelUrl?: string
  } | null

  const organizationId = body?.organizationId
  const seats = Math.max(1, Math.min(500, Number(body?.seats) || 1))
  const priceId = getSeatPriceId()
  if (!organizationId || !priceId) {
    return NextResponse.json({ error: 'organizationId and STRIPE_SEAT_PRICE_ID required' }, { status: 400 })
  }

  const auth = await requireBillingAdmin(req, organizationId)
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const origin = new URL(req.url).origin
  // Only same-origin return URLs — never let a caller bounce Stripe to another site.
  const successUrl = sameOriginUrl(body?.successUrl, origin, `${origin}/checkout/?status=success`)
  const cancelUrl = sameOriginUrl(body?.cancelUrl, origin, `${origin}/pricing/?checkout=cancel`)
  const customerEmail = body?.customerEmail || auth.email || undefined

  const session = await stripeForm('/checkout/sessions', {
    mode: 'subscription',
    'line_items[0][price]': priceId,
    'line_items[0][quantity]': seats,
    success_url: successUrl,
    cancel_url: cancelUrl,
    client_reference_id: organizationId,
    'metadata[organization_id]': organizationId,
    'metadata[seats]': String(seats),
    'subscription_data[metadata][organization_id]': organizationId,
    ...(customerEmail ? { customer_email: customerEmail } : {}),
  })

  return NextResponse.json({
    url: session.url,
    id: session.id,
    unitAmountUsd: SEAT_UNIT_AMOUNT_USD,
  })
}
