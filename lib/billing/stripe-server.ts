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
  // Trim: a secret pasted into a dashboard often carries a trailing newline/space.
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim()
  if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET is not set')
  if (!signatureHeader) throw new Error('Missing Stripe-Signature')

  // `t=…,v1=…,v1=…,v0=…` — there can be several v1 signatures (e.g. while a
  // secret is being rolled), so keep them all.
  let timestamp = ''
  const signatures: string[] = []
  for (const part of signatureHeader.split(',')) {
    const i = part.indexOf('=')
    if (i < 0) continue
    const k = part.slice(0, i).trim()
    const v = part.slice(i + 1).trim()
    if (k === 't') timestamp = v
    else if (k === 'v1') signatures.push(v)
  }
  if (!timestamp || !signatures.length) throw new Error('Invalid Stripe-Signature')

  // Reject replays older than Stripe's default 5-minute tolerance.
  const age = Math.abs(Date.now() / 1000 - Number(timestamp))
  if (!Number.isFinite(age) || age > 300) throw new Error('Webhook timestamp outside tolerance')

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

  if (!signatures.some((sig) => timingSafeEqual(sig, digest))) {
    throw new Error('Invalid webhook signature')
  }

  return JSON.parse(rawBody) as Record<string, unknown>
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
