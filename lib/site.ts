// Outbound URLs used by the app. The marketing website lives in a separate
// (private) repo; this repo is the product only.

import { isCloudEdition } from '@/lib/edition'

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

/** Privacy policy linked beside forms that collect personal details. Cloud uses the
 *  website's policy. Self-hosters are responsible for their own, so their builds show
 *  no link unless NEXT_PUBLIC_DEMOSTACKER_PRIVACY_URL is set. */
export const PRIVACY_URL: string | null =
  process.env.NEXT_PUBLIC_DEMOSTACKER_PRIVACY_URL || (isCloudEdition() ? `${SITE_URL}/privacy/` : null)
