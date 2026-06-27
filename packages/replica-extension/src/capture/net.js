// Network helpers shared by the capture pipeline. Cross-origin CSS/fonts/images
// are often blocked for content scripts, so these fall back to the background
// service worker's elevated fetch (the CORS bridge).
//
// Heavy enterprise SPAs (e.g. a MicroStrategy dashboard) reference hundreds of
// fonts/sprites, many of which 404 or are served dynamically. Fetching those one
// at a time, uncapped, hangs the capture until the tab crashes — so every asset
// fetch runs through a shared, deduped, budget-bounded layer (see createBudget).

const FETCH_TIMEOUT_MS = 8000
const ASSET_TIMEOUT_MS = 5000

/** A capture-scoped network budget. Bounds the *total* asset work so a runaway
 *  page can never freeze the pipeline:
 *   - one shared AbortController, so tripping the budget cancels all in-flight
 *     fetches at once;
 *   - a wall-clock deadline and a max-failures counter that trip it;
 *   - a dedup cache so each resolved URL is fetched at most once (icon fonts and
 *     sprites are referenced across many CSS blocks).
 *  `blown` is surfaced to the recorder bar so it can fall back to a screenshot. */
export function createBudget({ deadlineMs = 20000, maxFailures = 400 } = {}) {
  const ctrl = new AbortController()
  const deadline = Date.now() + deadlineMs
  let failures = 0
  const budget = {
    cache: new Map(),
    blown: false,
    get signal() {
      return ctrl.signal
    },
    trip() {
      if (budget.blown) return
      budget.blown = true
      try {
        ctrl.abort()
      } catch {
        /* already aborted */
      }
    },
    /** True once the deadline passed or too many fetches failed. Trips the budget. */
    expired() {
      if (!budget.blown && (Date.now() > deadline || failures >= maxFailures)) budget.trip()
      return budget.blown
    },
    noteFailure() {
      if (++failures >= maxFailures) budget.trip()
    },
  }
  return budget
}

/** Run `worker` over `items` with at most `limit` promises in flight. Replaces
 *  fully-sequential `for…await` loops so hundreds of asset fetches overlap. */
export async function pooled(items, limit, worker) {
  const queue = items.slice()
  const n = Math.max(1, Math.min(limit, queue.length))
  const runners = Array.from({ length: n }, async () => {
    while (queue.length) await worker(queue.shift())
  })
  await Promise.all(runners)
}

/** Fetch text, falling back to the background CORS bridge on failure. Both the
 *  direct request and the background round-trip are time-bounded so a stalled
 *  stylesheet can never freeze the capture pipeline. */
export async function fetchWithFallback(url, budget) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
  const link = budget && linkAbort(budget.signal, ctrl)
  try {
    const r = await fetch(url, { signal: ctrl.signal })
    if (r.ok) return await r.text()
    throw new Error(`HTTP ${r.status}`)
  } catch {
    return new Promise((resolve, reject) => {
      const bridgeTimer = setTimeout(
        () => reject(new Error('Background fetch timed out')),
        FETCH_TIMEOUT_MS,
      )
      chrome.runtime.sendMessage({ type: 'FETCH_URL', url }, (resp) => {
        clearTimeout(bridgeTimer)
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message))
        else if (resp?.ok) resolve(resp.text)
        else reject(new Error(resp?.error || 'Background fetch failed'))
      })
    })
  } finally {
    clearTimeout(t)
    if (link) link()
  }
}

/** Inline a binary resource as a base64 data URI, deduped and budget-bounded.
 *  Returns `null` (never throws) when the budget is blown or the fetch fails, so
 *  callers can leave the original reference untouched and degrade gracefully. */
export function inlineAsset(url, budget, maxKB = Infinity) {
  if (budget.expired()) return Promise.resolve(null)
  const cached = budget.cache.get(url)
  if (cached) return cached
  const p = urlToDataUri(url, maxKB, budget.signal).catch(() => {
    budget.noteFailure()
    return null
  })
  budget.cache.set(url, p)
  return p
}

/** Fetch a binary resource and return a base64 data URI. Enforces a size cap.
 *
 *  Credentials: same-origin assets are sent WITH the page's cookies, cross-origin
 *  ones WITHOUT. Logged-in apps (e.g. an authenticated dashboard) gate their fonts,
 *  icon sprites and images behind the session — fetching those with credentials
 *  omitted returns 401/404, so the captured screen loses all its styling. Including
 *  credentials only for the page's own origin fixes that while still never leaking
 *  the session cookie to third-party CDNs/trackers.
 *
 *  `signal` (the budget's shared AbortController) lets a blown budget cancel this
 *  fetch on top of its own 5s timeout. */
export async function urlToDataUri(url, maxKB = Infinity, signal) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), ASSET_TIMEOUT_MS)
  const link = signal && linkAbort(signal, ctrl)
  let sameOrigin = false
  try {
    sameOrigin = new URL(url, location.href).origin === location.origin
  } catch {
    /* unparseable — treat as cross-origin (omit credentials) */
  }
  let r
  try {
    r = await fetch(url, { signal: ctrl.signal, credentials: sameOrigin ? 'include' : 'omit' })
  } finally {
    clearTimeout(t)
    if (link) link()
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const blob = await r.blob()
  if (blob.size > maxKB * 1024) throw new Error('Too large')
  return blobToDataUri(blob)
}

/** Read a Blob as a base64 data URI. */
export function blobToDataUri(blob) {
  return new Promise((res, rej) => {
    const reader = new FileReader()
    reader.onload = () => res(reader.result)
    reader.onerror = rej
    reader.readAsDataURL(blob)
  })
}

/** Abort `child` when `parent` aborts; returns a cleanup to detach the listener. */
function linkAbort(parent, child) {
  if (parent.aborted) {
    child.abort()
    return null
  }
  const onAbort = () => child.abort()
  parent.addEventListener('abort', onAbort, { once: true })
  return () => parent.removeEventListener('abort', onAbort)
}
