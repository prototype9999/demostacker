// Network helpers shared by the capture pipeline. Cross-origin CSS/fonts/images
// are often blocked for content scripts, so these fall back to the background
// service worker's elevated fetch (the CORS bridge).

const FETCH_TIMEOUT_MS = 8000

/** Fetch text, falling back to the background CORS bridge on failure. Both the
 *  direct request and the background round-trip are time-bounded so a stalled
 *  stylesheet can never freeze the capture pipeline. */
export async function fetchWithFallback(url) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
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
  }
}

/** Fetch a binary resource and return a base64 data URI. Enforces a size cap.
 *
 *  Credentials: same-origin assets are sent WITH the page's cookies, cross-origin
 *  ones WITHOUT. Logged-in apps (e.g. an authenticated dashboard) gate their fonts,
 *  icon sprites and images behind the session — fetching those with credentials
 *  omitted returns 401/404, so the captured screen loses all its styling. Including
 *  credentials only for the page's own origin fixes that while still never leaking
 *  the session cookie to third-party CDNs/trackers. */
export async function urlToDataUri(url, maxKB = Infinity) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), 5000)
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
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const blob = await r.blob()
  if (blob.size > maxKB * 1024) throw new Error('Too large')
  return new Promise((res, rej) => {
    const reader = new FileReader()
    reader.onload = () => res(reader.result)
    reader.onerror = rej
    reader.readAsDataURL(blob)
  })
}
