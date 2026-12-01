import { NextResponse } from 'next/server'
import { billingConfigured, isStripeMockMode, stripeForm } from '@/lib/billing/stripe-server'
import { getServiceSupabase } from '@/lib/billing/supabase-admin'
import { requireBillingAdmin } from '@/lib/billing/require-billing-admin'

/** POST { organizationId, returnUrl } → Stripe Customer Portal URL */
export async function POST(req: Request) {
  if (!billingConfigured()) {
    return NextResponse.json(
      { error: 'Billing is only available on DemoStacker Cloud.' },
      { status: 503 },
    )
  }

  const body = await req.json().catch(() => null) as {
    organizationId?: string
    returnUrl?: string
  } | null

  const organizationId = body?.organizationId
  if (!organizationId) {
    return NextResponse.json({ error: 'organizationId required' }, { status: 400 })
  }

  const auth = await requireBillingAdmin(req, organizationId)
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const admin = getServiceSupabase()
  if (!admin) {
    return NextResponse.json({ error: 'Server billing not configured' }, { status: 503 })
  }

  const { data: org, error } = await admin
    .from('organizations')
    .select('stripe_customer_id')
    .eq('id', organizationId)
    .maybeSingle()

  if (error || !org?.stripe_customer_id) {
    return NextResponse.json({ error: 'No Stripe customer for this organization' }, { status: 404 })
  }

  const origin = new URL(req.url).origin
  const returnUrl = body?.returnUrl || `${origin}/org`

  if (isStripeMockMode()) {
    return NextResponse.json({
      url: `${returnUrl}${returnUrl.includes('?') ? '&' : '?'}billing=mock-portal`,
      mock: true,
    })
  }

  const session = await stripeForm('/billing_portal/sessions', {
    customer: org.stripe_customer_id,
    return_url: returnUrl,
  })

  return NextResponse.json({ url: session.url })
}
