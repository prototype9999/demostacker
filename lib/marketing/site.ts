// Marketing-site constants shared by the public pages, the Help Center and checkout.
// Keep URLs here so a repo move or a new Cloud domain is a one-line change.

/** Public Community Edition repository. */
export const GITHUB_REPO_URL = 'https://github.com/prototype9999/demostacker'

/** Self-hosting guide in the repo. */
export const SELF_HOST_GUIDE_URL = `${GITHUB_REPO_URL}/blob/main/docs/self-hosting.md`

/** Contributing guide in the repo. */
export const CONTRIBUTING_URL = `${GITHUB_REPO_URL}/blob/main/CONTRIBUTING.md`

/** Issue tracker. */
export const ISSUES_URL = `${GITHUB_REPO_URL}/issues`

/** Sales / Enterprise contact. */
export const SALES_EMAIL = 'sales@demostacker.com'

/**
 * Where the hosted Cloud product lives. A Community Edition build (static
 * export, no billing API) sends "Start with Cloud" here; a Cloud build uses its
 * own origin. Override with NEXT_PUBLIC_DEMOSTACKER_CLOUD_URL.
 */
export const CLOUD_URL = (process.env.NEXT_PUBLIC_DEMOSTACKER_CLOUD_URL || 'https://www.demostacker.com').replace(/\/$/, '')
