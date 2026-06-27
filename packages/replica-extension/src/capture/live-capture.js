// Live Capture orchestration (ISOLATED world). Drives the MAIN-world recorder
// (net-recorder.js) via window.postMessage and, on finish, harvests the recorded
// network log plus a clean entry document for replay.

const ORIGIN = () => location.origin

/** Begin buffering network responses. */
export function startLiveRecording() {
  window.postMessage({ source: 'ds-rec-ctl', cmd: 'start' }, ORIGIN())
}

/** Stop buffering (the buffer is retained until harvested). */
export function stopLiveRecording() {
  window.postMessage({ source: 'ds-rec-ctl', cmd: 'stop' }, ORIGIN())
}

/** Collect the entry HTML + recorded log for upload.
 *  Entry HTML: re-fetched same-origin (with cookies) so we get the server shell
 *  with its <script>/<link> tags intact, rather than the SPA-mutated live DOM. */
export async function harvestLive() {
  let entryHtml = ''
  try {
    const r = await fetch(location.href, { credentials: 'include' })
    if (r.ok) entryHtml = await r.text()
  } catch {
    /* fall back to the live DOM below */
  }
  if (!entryHtml) entryHtml = '<!DOCTYPE html>\n' + document.documentElement.outerHTML

  const { log, base } = await new Promise((resolve) => {
    const id = Math.random().toString(36).slice(2)
    const onMsg = (e) => {
      if (e.source === window && e.data?.source === 'ds-rec-dump' && e.data.id === id) {
        window.removeEventListener('message', onMsg)
        resolve({ log: e.data.log || [], base: e.data.base || location.href })
      }
    }
    window.addEventListener('message', onMsg)
    window.postMessage({ source: 'ds-rec-ctl', cmd: 'harvest', id }, ORIGIN())
    // Don't hang the finish flow if the recorder never answers.
    setTimeout(() => {
      window.removeEventListener('message', onMsg)
      resolve({ log: [], base: location.href })
    }, 5000)
  })

  return { entryHtml, log, baseUrl: base }
}
