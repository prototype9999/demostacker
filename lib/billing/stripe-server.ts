import { isBillingEnabled, isCloudEdition } from '@/lib/edition'
import {
  SEAT_UNIT_AMOUNT_USD,
  SEAT_YEARLY_AMOUNT_USD,
  type BillingInterval,
  isBillingInterval,
} from '@/lib/billing/constants'

export {
  SEAT_UNIT_AMOUNT_USD,
  SEAT_YEARLY_AMOUNT_USD,
  seatAmountForInterval,
  isBillingInterval,
} from '@/lib/billing/constants'
export type { BillingInterval } from '@/lib/billing/constants'

const STRIPE_API = 'https://api.stripe.com/v1'

/**
 * Local-only Cloud QA path (checkout/portal without real Stripe secrets).
 * Hard-disabled on any Vercel deploy and when NODE_ENV=production so a
 * mistaken STRIPE_BILLING_MODE=mock cannot skip webhook auth in hosted envs.
 */
export function isStripeMockMode(): boolean {
  if (process.env.STRIPE_BILLING_MODE !== 'mock' || !isCloudEdition()) return false
  // Vercel sets VERCEL=1 on production, preview, and Vercel-hosted development.
  if (process.env.VERCEL === '1' || process.env.VERCEL === 'true') return false
  if (process.env.VERCEL_ENV === 'production' || process.env.VERCEL_ENV === 'preview') {
    return false
  }
  if (process.env.NODE_ENV === 'production') return false
  return true
}

/** Unsigned mock webhook JSON is allowed only in local mock mode without a real secret. */
export function allowUnsignedMockWebhook(): boolean {
  return isStripeMockMode() && !process.env.STRIPE_WEBHOOK_SECRET
}

export function billingConfigured(): boolean {
  if (isStripeMockMode()) return true
  // Monthly Price is the minimum; yearly Price is required only when that interval is chosen.
  return (
    isBillingEnabled() &&
    !!process.env.STRIPE_SECRET_KEY &&
    !!process.env.STRIPE_SEAT_PRICE_ID &&
    !!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  )
}

export function getSeatPriceId(interval: BillingInterval = 'month'): string | null {
  if (interval === 'year') {
    return process.env.STRIPE_SEAT_PRICE_ID_YEARLY || null
  }
  return process.env.STRIPE_SEAT_PRICE_ID || null
}

export function parseBillingInterval(value: unknown, fallback: BillingInterval = 'month'): BillingInterval {
  return isBillingInterval(value) ? value : fallback
}

/**
 * Interval from a Stripe Subscription object.
 * Prefer the live price recurring interval (portal plan switches update the
 * price but not checkout metadata).
 */
export function intervalFromSubscription(sub: Record<string, unknown>): BillingInterval | null {
  const items = sub.items as { data?: { price?: { recurring?: { interval?: string } } }[] } | undefined
  const stripeInterval = items?.data?.[0]?.price?.recurring?.interval
  if (stripeInterval === 'year' || stripeInterval === 'month') return stripeInterval

  const meta = sub.metadata as { billing_interval?: string } | undefined
  if (isBillingInterval(meta?.billing_interval)) return meta.billing_interval
  return null
}

export async function stripeForm(
  path: string,
  params: Record<string, string | number | undefined>,
  method: 'POST' | 'GET' = 'POST',
): Promise<Record<string, unknown>> {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set')

  const body = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === '') continue
    body.set(k, String(v))
  }

  const res = await fetch(`${STRIPE_API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: method === 'GET' ? undefined : body,
  })

  const json = (await res.json()) as Record<string, unknown>
  if (!res.ok) {
    const err = json.error as { message?: string } | undefined
    throw new Error(err?.message || `Stripe error ${res.status}`)
  }
  return json
}

/** Verify Stripe-Signature using the webhook secret (HMAC SHA-256). */
export async function verifyStripeWebhook(
  rawBody: string,
  signatureHeader: string | null,
): Promise<Record<string, unknown>> {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET is not set')
  if (!signatureHeader) throw new Error('Missing Stripe-Signature')

  const parts = Object.fromEntries(
    signatureHeader.split(',').map((p) => {
      const [k, v] = p.split('=')
      return [k, v]
    }),
  )
  const timestamp = parts.t
  const v1 = parts.v1
  if (!timestamp || !v1) throw new Error('Invalid Stripe-Signature')

  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signed = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`${timestamp}.${rawBody}`),
  )
  const digest = Array.from(new Uint8Array(signed))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')

  if (digest !== v1) throw new Error('Invalid webhook signature')

  return JSON.parse(rawBody) as Record<string, unknown>
}
