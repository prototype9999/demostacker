// Sandbox Mode capture (parallel to screenshot.js). Serialises the live DOM into a
// self-contained HTML clone and returns a step the upload path stores as a
// `sandbox_screens` row. Cross-origin assets are fetched through the background
// service worker (FETCH_ASSET), which is exempt from CORS via the extension's
// host_permissions — no new manifest permission.

import { serializeSandbox } from './sandbox-serializer.js'
import { SANDBOX_RUNTIME } from './sandbox-runtime.js'

// Fetch an asset via the background worker. Resolves to the serialiser's fetchAsset
// shape: { ok, contentType, base64, text } | { ok:false }.
function bridgedFetch(url) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ type: 'FETCH_ASSET', url }, (resp) => {
        if (chrome.runtime.lastError || !resp) resolve({ ok: false })
        else resolve(resp)
      })
    } catch {
      resolve({ ok: false })
    }
  })
}

export async function captureSandboxStep(label, onProgress) {
  const { html, bytes, stats, warnings } = await serializeSandbox(document, {
    fetchAsset: bridgedFetch,
    runtimeScript: SANDBOX_RUNTIME,
    onProgress,
  })
  return {
    id: crypto.randomUUID(),
    kind: 'sandbox',
    label,
    html,
    bytes,
    stats,
    warnings: warnings || [],
    baseUrl: location.href,
    capturedAt: new Date().toISOString(),
  }
}
