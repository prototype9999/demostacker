// Streams a captured screen to the background worker over a chunked Port.
//
// A captured screen is a single self-contained HTML string with every asset
// inlined, so a heavy app (e.g. a MicroStrategy dashboard) can run to tens or
// hundreds of MB. `chrome.runtime.sendMessage` caps a single message at 64 MiB,
// which silently rejected those captures — the callback never fired and the
// recorder bar hung until its timeout. A long-lived Port lets us slice the HTML
// into sub-cap chunks; the background reassembles them, stores the HTML in
// Supabase Storage, and records a metadata row. Resolves to { ok, error? }.

// Chars per slice. HTML carrying base64 assets is mostly single-byte, so this is
// ~24 MiB on the wire — comfortably under the 64 MiB per-message cap even if some
// runs are multi-byte.
const CHUNK = 24 * 1024 * 1024
// Large captures over a slow link legitimately take a while; bound it so the bar
// always leaves the in-progress state even if the background never replies.
const UPLOAD_TIMEOUT_MS = 120000

export function uploadScreen(screen) {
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
      port = chrome.runtime.connect({ name: 'upload-screen' })
    } catch (e) {
      finish({ ok: false, error: e.message })
      return
    }
    port.onMessage.addListener((msg) => {
      if (msg && msg.kind === 'result') finish({ ok: !!msg.ok, error: msg.error })
    })
    // Fires if the service worker dies mid-upload (or rejects the connection).
    port.onDisconnect.addListener(() => {
      finish({ ok: false, error: chrome.runtime.lastError?.message || 'Upload connection closed' })
    })

    const { html, ...meta } = screen
    const total = Math.ceil(html.length / CHUNK)
    try {
      port.postMessage({ kind: 'meta', screen: meta, total })
      for (let i = 0, n = 0; i < html.length; i += CHUNK, n++) {
        port.postMessage({ kind: 'chunk', index: n, data: html.slice(i, i + CHUNK) })
      }
      port.postMessage({ kind: 'end' })
    } catch (e) {
      finish({ ok: false, error: e.message })
    }
  })
}
