import { NextResponse } from 'next/server'
import { verifyStripeWebhook } from '@/lib/billing/stripe-server'
import { getServiceSupabase } from '@/lib/billing/supabase-admin'

/**
 * Stripe webhook — keeps organizations.seat_limit + subscription_status in sync.
 * Configure endpoint: /api/billing/webhook
 */
export async function POST(req: Request) {
  const rawBody = await req.text()
  let event: Record<string, unknown>
  try {
    event = await verifyStripeWebhook(rawBody, req.headers.get('stripe-signature'))
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid signature' },
      { status: 400 },
    )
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
    const seats = Number(
      (dataObject.metadata as { seats?: string } | undefined)?.seats || 0,
    )

    if (organizationId) {
      const { data: org } = await admin
        .from('organizations')
        .select('features')
        .eq('id', organizationId)
        .maybeSingle()
      const features = {
        ...((org?.features as Record<string, boolean> | null) || {}),
        aiAssist: true,
      }
      await admin
        .from('organizations')
        .update({
          stripe_customer_id: customerId || null,
          stripe_subscription_id: subscriptionId || null,
          subscription_status: 'active',
          ...(seats > 0 ? { seat_limit: seats } : {}),
          features,
        })
        .eq('id', organizationId)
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

    const mapped =
      status === 'active' || status === 'trialing'
        ? status
        : status === 'past_due'
          ? 'past_due'
          : 'canceled'

    const patch: Record<string, unknown> = { subscription_status: mapped }
    if (quantity > 0) patch.seat_limit = quantity

    const apply = async (id: string) => {
      if (mapped === 'canceled') {
        const { data: org } = await admin
          .from('organizations')
          .select('features')
          .eq('id', id)
          .maybeSingle()
        const features = {
          ...((org?.features as Record<string, boolean> | null) || {}),
          aiAssist: false,
        }
        await admin.from('organizations').update({ ...patch, features }).eq('id', id)
      } else {
        await admin.from('organizations').update(patch).eq('id', id)
      }
    }

    if (organizationId) {
      await apply(organizationId)
    } else if (subscriptionId) {
      const { data: rows } = await admin
        .from('organizations')
        .select('id')
        .eq('stripe_subscription_id', subscriptionId)
      for (const row of rows || []) await apply(row.id)
    }
  }

  return NextResponse.json({ received: true })
}
