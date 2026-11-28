/**
 * DemoStacker edition detection.
 *
 * - `ce` (default): Community Edition — self-host / public OSS build.
 * - `cloud`: paid hosted product; enables billing UI and Cloud plugin loading.
 *
 * Set `NEXT_PUBLIC_DEMOSTACKER_EDITION=cloud` on the paid deploy only.
 */

export type DemoStackerEdition = 'ce' | 'cloud'

export function getEdition(): DemoStackerEdition {
  const raw = (process.env.NEXT_PUBLIC_DEMOSTACKER_EDITION || 'ce').toLowerCase()
  return raw === 'cloud' ? 'cloud' : 'ce'
}

export function isCloudEdition(): boolean {
  return getEdition() === 'cloud'
}

/** Cloud billing / seat checkout is available when edition is cloud and Stripe is configured. */
export function isBillingEnabled(): boolean {
  return (
    isCloudEdition() &&
    !!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY &&
    !!process.env.STRIPE_SECRET_KEY
  )
}
