/** Billing interval for DemoStacker Cloud seat subscriptions. */
export type BillingInterval = 'month' | 'year'

/** $10 USD per seat per month (DemoStacker Cloud). Confirm with product before launch. */
export const SEAT_UNIT_AMOUNT_USD = 10

/**
 * Placeholder yearly list price per seat (~2 months free vs 12× monthly).
 * Confirm with Cristian / Stripe Price before going live.
 */
export const SEAT_YEARLY_AMOUNT_USD = 100

export function seatAmountForInterval(interval: BillingInterval): number {
  return interval === 'year' ? SEAT_YEARLY_AMOUNT_USD : SEAT_UNIT_AMOUNT_USD
}

export function isBillingInterval(value: unknown): value is BillingInterval {
  return value === 'month' || value === 'year'
}
