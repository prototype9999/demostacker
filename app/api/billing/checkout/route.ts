import { NextResponse } from 'next/server'
import { billingConfigured, getSeatPriceId, stripeForm, SEAT_UNIT_AMOUNT_USD } from '@/lib/billing/stripe-server'
import { getServiceSupabase } from '@/lib/billing/supabase-admin'

/**
 * POST { organizationId, seats, customerEmail, successUrl, cancelUrl }
 * Creates a Stripe Checkout session for $10/seat/month.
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

  const origin = new URL(req.url).origin
  const successUrl = body?.successUrl || `${origin}/pricing?checkout=success`
  const cancelUrl = body?.cancelUrl || `${origin}/pricing?checkout=cancel`

  const session = await stripeForm('/checkout/sessions', {
    mode: 'subscription',
    'line_items[0][price]': priceId,
    'line_items[0][quantity]': seats,
    success_url: successUrl,
    cancel_url: cancelUrl,
    client_reference_id: organizationId,
    'metadata[organization_id]': organizationId,
    'metadata[seats]': seats,
    'subscription_data[metadata][organization_id]': organizationId,
    ...(body?.customerEmail ? { customer_email: body.customerEmail } : {}),
  })

  // Best-effort: stash pending seat count on the org.
  const admin = getServiceSupabase()
  if (admin) {
    await admin
      .from('organizations')
      .update({ seat_limit: seats, subscription_status: 'trialing' })
      .eq('id', organizationId)
  }

  return NextResponse.json({
    url: session.url,
    id: session.id,
    unitAmountUsd: SEAT_UNIT_AMOUNT_USD,
  })
}
