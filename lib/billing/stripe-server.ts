import { isBillingEnabled } from '@/lib/edition'
export { SEAT_UNIT_AMOUNT_USD } from '@/lib/billing/constants'

const STRIPE_API = 'https://api.stripe.com/v1'

export function billingConfigured(): boolean {
  return (
    isBillingEnabled() &&
    !!process.env.STRIPE_SECRET_KEY &&
    !!process.env.STRIPE_SEAT_PRICE_ID &&
    !!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  )
}

export function getSeatPriceId(): string | null {
  return process.env.STRIPE_SEAT_PRICE_ID || null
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
