import { NextResponse } from 'next/server'
import { verifyStripeWebhook } from '@/lib/billing/stripe-server'
import { getServiceSupabase } from '@/lib/billing/supabase-admin'

type Admin = NonNullable<ReturnType<typeof getServiceSupabase>>

/**
 * Downgrade to Free: keep at most ONE hub shared externally. Extra hub links are
 * paused (never deleted) — newest hub stays live; the owner can re-activate a
 * different one after revoking it. Mirrors the PLAN_HUB_LIMIT trigger.
 */
async function pauseExtraHubShares(admin: Admin, organizationId: string): Promise<void> {
  const { data: members } = await admin.from('profiles').select('id').eq('organization_id', organizationId)
  const ids = (members || []).map((m) => m.id as string)
  if (!ids.length) return
  const { data: shares } = await admin
    .from('shares')
    .select('id, hub_id, created_at')
    .eq('target_kind', 'hub')
    .eq('status', 'active')
    .in('user_id', ids)
    .order('created_at', { ascending: false })
  const rows = (shares || []) as { id: string; hub_id: string | null }[]
  const keepHub = rows.find((r) => r.hub_id)?.hub_id
  const toPause = rows.filter((r) => r.hub_id && r.hub_id !== keepHub).map((r) => r.id)
  if (toPause.length) await admin.from('shares').update({ status: 'paused' }).in('id', toPause)
}

/**
 * Stripe webhook — keeps organizations.seat_limit + subscription_status + plan in sync.
 * Configure endpoint: https://<app host>/api/billing/webhook/ — with the trailing
 * slash: next.config sets trailingSlash, so the bare path answers 308 and Stripe
 * does not follow redirects.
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
        .select('features, plan')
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
          // Self-serve (free/trial) orgs become paid; `unlimited` orgs stay as-is.
          // (Only when the column exists — pre-migration databases skip it.)
          ...(org?.plan === 'free' ? { plan: 'paid' } : {}),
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
      const { data: org } = await admin
        .from('organizations')
        .select('features, plan')
        .eq('id', id)
        .maybeSingle()
      const entitled = mapped === 'active' || mapped === 'trialing'
      const features = {
        ...((org?.features as Record<string, boolean> | null) || {}),
        aiAssist: entitled,
      }
      // Cancelled Cloud subscription → permanent Free plan (1 shared hub, badge).
      // Only self-serve orgs move; `unlimited` (legacy / enterprise / manually
      // provisioned, or pre-migration rows with no plan column) are never touched.
      const selfServe = org?.plan === 'free' || org?.plan === 'paid'
      const plan = !selfServe
        ? undefined
        : mapped === 'canceled'
          ? 'free'
          : mapped === 'past_due'
            ? undefined
            : 'paid'
      await admin
        .from('organizations')
        .update({ ...patch, features, ...(plan ? { plan } : {}) })
        .eq('id', id)
      if (plan === 'free') await pauseExtraHubShares(admin, id)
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
