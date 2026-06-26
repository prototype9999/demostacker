// Network helpers shared by the capture pipeline. Cross-origin CSS/fonts/images
// are often blocked for content scripts, so these fall back to the background
// service worker's elevated fetch (the CORS bridge).

/** Fetch text, falling back to the background CORS bridge on failure. */
export async function fetchWithFallback(url) {
  try {
    const r = await fetch(url)
    if (r.ok) return r.text()
    throw new Error(`HTTP ${r.status}`)
  } catch {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ type: 'FETCH_URL', url }, (resp) => {
        if (resp?.ok) resolve(resp.text)
        else reject(new Error(resp?.error || 'Background fetch failed'))
      })
    })
  }
}

/** Fetch a binary resource and return a base64 data URI. Enforces a size cap. */
export async function urlToDataUri(url, maxKB = Infinity) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), 5000)
  let r
  try {
    r = await fetch(url, { signal: ctrl.signal, credentials: 'omit' })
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
