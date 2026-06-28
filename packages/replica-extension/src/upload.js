// Streams a captured screenshot to the background worker over a chunked Port.
//
// A full-page PNG data URL can exceed chrome.runtime.sendMessage's 64 MiB
// per-message cap, so we slice it into sub-cap chunks over a long-lived Port.
// The background reassembles them, uploads the image to Supabase Storage, and
// inserts a `demo_steps` row. Resolves to { ok, error? }.

// Chars per slice (~24 MiB on the wire, well under the 64 MiB cap).
const CHUNK = 24 * 1024 * 1024
const UPLOAD_TIMEOUT_MS = 120000

export function uploadStep(step) {
  return new Promise((resolve) => {
    let settled = false
    const finish = (res) => {
      if (settled) return
      settled = true
      clearTimeout(guard)
      try { port.disconnect() } catch { /* already disconnected */ }
      resolve(res)
    }
    const guard = setTimeout(() => finish({ ok: false, error: 'Upload timed out' }), UPLOAD_TIMEOUT_MS)

    let port
    try {
      port = chrome.runtime.connect({ name: 'upload-step' })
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

    const { dataUrl, ...meta } = step
    const total = Math.ceil(dataUrl.length / CHUNK)
    try {
      port.postMessage({ kind: 'meta', step: meta, total })
      for (let i = 0, n = 0; i < dataUrl.length; i += CHUNK, n++) {
        port.postMessage({ kind: 'chunk', index: n, data: dataUrl.slice(i, i + CHUNK) })
      }
      port.postMessage({ kind: 'end' })
    } catch (e) {
      finish({ ok: false, error: e.message })
    }
  })
}
