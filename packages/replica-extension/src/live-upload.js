// Streams a live capture (entry HTML + recorded network log) to the background
// worker over a chunked Port — same pattern as upload.js, but two payloads. The
// network log of a heavy app can be large, so both are sliced under the 64 MiB
// per-message cap and reassembled in the background. Resolves to { ok, error? }.

const CHUNK = 24 * 1024 * 1024
const UPLOAD_TIMEOUT_MS = 180000

export function uploadLive(capture) {
  return new Promise((resolve) => {
    let settled = false
    const finish = (res) => {
      if (settled) return
      settled = true
      clearTimeout(guard)
      try { port.disconnect() } catch { /* already gone */ }
      resolve(res)
    }
    const guard = setTimeout(() => finish({ ok: false, error: 'Upload timed out' }), UPLOAD_TIMEOUT_MS)

    let port
    try {
      port = chrome.runtime.connect({ name: 'upload-live' })
    } catch (e) {
      finish({ ok: false, error: e.message })
      return
    }
    port.onMessage.addListener((msg) => {
      if (msg && msg.kind === 'result') finish({ ok: !!msg.ok, error: msg.error })
    })
    port.onDisconnect.addListener(() => {
      finish({ ok: false, error: chrome.runtime.lastError?.message || 'Upload connection closed' })
    })

    const entry = capture.entryHtml || ''
    const logStr = JSON.stringify(capture.log || [])
    const totalEntry = Math.ceil(entry.length / CHUNK)
    const totalLog = Math.ceil(logStr.length / CHUNK)
    try {
      port.postMessage({ kind: 'meta', baseUrl: capture.baseUrl, totalEntry, totalLog })
      for (let i = 0, n = 0; i < entry.length; i += CHUNK, n++) {
        port.postMessage({ kind: 'entry', index: n, data: entry.slice(i, i + CHUNK) })
      }
      for (let i = 0, n = 0; i < logStr.length; i += CHUNK, n++) {
        port.postMessage({ kind: 'log', index: n, data: logStr.slice(i, i + CHUNK) })
      }
      port.postMessage({ kind: 'end' })
    } catch (e) {
      finish({ ok: false, error: e.message })
    }
  })
}
