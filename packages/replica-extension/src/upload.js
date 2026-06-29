// Streams a captured step to the background worker over a chunked Port.
//
// A full-page PNG data URL (screenshots) or a self-contained HTML string (sandbox)
// can exceed chrome.runtime.sendMessage's 64 MiB per-message cap, so we slice the
// payload into sub-cap chunks over a long-lived Port. The background reassembles
// them, uploads to Supabase Storage, and inserts the matching row (a `demo_steps`
// row for screenshots, a `sandbox_screens` row for sandbox). Resolves to
// { ok, error? }. An optional onProgress(sent, total) reports chunk progress.

// Chars per slice (~24 MiB on the wire, well under the 64 MiB cap).
const CHUNK = 24 * 1024 * 1024
const UPLOAD_TIMEOUT_MS = 120000

export function uploadStep(step, onProgress) {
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

    // The payload is a screenshot data URL or a sandbox HTML string; `kind` tells
    // the background which Storage object + table to write.
    const { dataUrl, html, ...meta } = step
    const payload = html != null ? html : dataUrl
    meta.kind = step.kind || (html != null ? 'sandbox' : 'screenshot')
    const total = Math.ceil(payload.length / CHUNK)
    try {
      port.postMessage({ kind: 'meta', step: meta, total })
      let n = 0
      for (let i = 0; i < payload.length; i += CHUNK, n++) {
        port.postMessage({ kind: 'chunk', index: n, data: payload.slice(i, i + CHUNK) })
        if (onProgress) onProgress(n + 1, total)
      }
      port.postMessage({ kind: 'end' })
    } catch (e) {
      finish({ ok: false, error: e.message })
    }
  })
}
