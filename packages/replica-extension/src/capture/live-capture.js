// Live Capture orchestration (ISOLATED world). Drives the MAIN-world recorder
// (net-recorder.js) via window.postMessage and, on finish, harvests:
//   1. the entry HTML (re-fetched same-origin for a clean shell),
//   2. the recorded fetch/XHR responses (dynamic data calls), and
//   3. every static subresource the app loaded (scripts/CSS/images/fonts) —
//      re-fetched same-origin from the Performance timeline + DOM, since those are
//      browser-initiated and the fetch/XHR recorder never sees them. Without these
//      the replay has no app code and renders blank.

const ORIGIN = () => location.origin

export function startLiveRecording() {
  window.postMessage({ source: 'ds-rec-ctl', cmd: 'start' }, ORIGIN())
}
export function stopLiveRecording() {
  window.postMessage({ source: 'ds-rec-ctl', cmd: 'stop' }, ORIGIN())
}

export async function harvestLive() {
  let entryHtml = ''
  try {
    const r = await fetch(location.href, { credentials: 'include' })
    if (r.ok) entryHtml = await r.text()
  } catch {
    /* fall back to the live DOM */
  }
  if (!entryHtml) entryHtml = '<!DOCTYPE html>\n' + document.documentElement.outerHTML

  const { log: liveLog, base } = await harvestRecorderLog()

  // Re-fetch static subresources the recorder couldn't see, skipping anything the
  // live log already covers.
  const have = new Set(liveLog.map((e) => e.method.toUpperCase() + ' ' + stripHash(e.url)))
  const resourceLog = await captureSubresources(have)

  return { entryHtml, log: liveLog.concat(resourceLog), baseUrl: base }
}

function harvestRecorderLog() {
  return new Promise((resolve) => {
    const id = Math.random().toString(36).slice(2)
    const onMsg = (e) => {
      if (e.source === window && e.data?.source === 'ds-rec-dump' && e.data.id === id) {
        window.removeEventListener('message', onMsg)
        resolve({ log: e.data.log || [], base: e.data.base || location.href })
      }
    }
    window.addEventListener('message', onMsg)
    window.postMessage({ source: 'ds-rec-ctl', cmd: 'harvest', id }, ORIGIN())
    setTimeout(() => {
      window.removeEventListener('message', onMsg)
      resolve({ log: [], base: location.href })
    }, 5000)
  })
}

// Collect same-origin static resources from the Performance timeline + DOM and
// re-fetch them (with cookies). Cross-origin assets are skipped (CORS would block
// reading them). Bounded so a heavy SPA can't produce an unbounded recording.
async function captureSubresources(have) {
  const MAX_TOTAL = 60 * 1024 * 1024
  const MAX_ONE = 15 * 1024 * 1024
  const CONCURRENCY = 8

  const urls = new Set()
  try {
    performance.getEntriesByType('resource').forEach((e) => urls.add(e.name))
  } catch {
    /* Performance API unavailable */
  }
  document.querySelectorAll('script[src]').forEach((s) => s.src && urls.add(s.src))
  document.querySelectorAll('link[rel="stylesheet"][href]').forEach((l) => l.href && urls.add(l.href))
  document.querySelectorAll('img[src]').forEach((i) => i.src && urls.add(i.src))

  const origin = location.origin
  const targets = Array.from(urls).filter((u) => {
    if (!u || u.startsWith('data:') || u.startsWith('blob:')) return false
    if (have.has('GET ' + stripHash(u))) return false
    try {
      return new URL(u).origin === origin
    } catch {
      return false
    }
  })

  const out = []
  let total = 0
  let i = 0
  async function worker() {
    while (i < targets.length && total < MAX_TOTAL) {
      const u = targets[i++]
      try {
        const r = await fetch(u, { credentials: 'include' })
        if (!r.ok) continue
        const ct = r.headers.get('content-type') || ''
        if (/text|json|javascript|ecmascript|xml|css|svg|html/i.test(ct)) {
          const t = await r.text()
          total += t.length
          out.push({ method: 'GET', url: abs(u), status: r.status, ct, body: t, enc: 'text' })
        } else {
          const b = await r.blob()
          if (b.size > MAX_ONE) continue
          total += b.size
          out.push({ method: 'GET', url: abs(u), status: r.status, ct, body: await blobToB64(b), enc: 'b64' })
        }
      } catch {
        /* skip unreachable / CORS-blocked */
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  return out
}

function stripHash(u) {
  const i = u.indexOf('#')
  return i === -1 ? u : u.slice(0, i)
}
function abs(u) {
  try {
    return stripHash(new URL(u, location.href).href)
  } catch {
    return stripHash(u)
  }
}
function blobToB64(blob) {
  return blob.arrayBuffer().then((buf) => {
    const bytes = new Uint8Array(buf)
    let bin = ''
    const CH = 0x8000
    for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH))
    return btoa(bin)
  })
}
