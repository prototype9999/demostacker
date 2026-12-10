// Outbound URLs used by the app. The marketing website lives in a separate
// (private) repo; this repo is the product only.

/** Public Community Edition repository. */
export const GITHUB_REPO_URL = 'https://github.com/prototype9999/demostacker'

/** Self-hosting guide in the repo. */
export const SELF_HOST_GUIDE_URL = `${GITHUB_REPO_URL}/blob/main/docs/self-hosting.md`

/** The DemoStacker website (pricing, product info). Override with
 *  NEXT_PUBLIC_DEMOSTACKER_SITE_URL. */
export const SITE_URL = (process.env.NEXT_PUBLIC_DEMOSTACKER_SITE_URL || 'https://www.demostacker.com').replace(/\/$/, '')

/** The hosted DemoStacker Cloud app. A Community Edition build has no billing,
 *  so its /checkout hands off here. Override with NEXT_PUBLIC_DEMOSTACKER_CLOUD_URL. */
export const CLOUD_APP_URL = (process.env.NEXT_PUBLIC_DEMOSTACKER_CLOUD_URL || 'https://app.demostacker.com').replace(/\/$/, '')
