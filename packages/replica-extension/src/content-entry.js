// Esbuild entry point for the content script. Listens for the capture trigger
// from the popup, runs the pipeline, and hands the screen to the background
// service worker for upload to DemoStacker.

import { captureScreenWithFallback } from './capture/fallback.js'
import { initRecorderBar } from './recorder-bar.js'
import { uploadScreen } from './upload.js'
import { startLiveRecording, stopLiveRecording, harvestLive } from './capture/live-capture.js'
import { uploadLive } from './live-upload.js'

// The popup injects this script on demand (chrome.scripting) so a recording
// session can start in a tab that was already open before the extension loaded —
// without that, the page has no content script and the capture bar only appears
// after a manual refresh. Guard so a tab that DOES already have the script (normal
// load, or a second inject) doesn't double-register listeners or mount two bars.
if (window.__demostackerContentLoaded) {
  // Already initialised in this page — re-assert the bar in case a session was
  // started while we were loading, then bail out of re-binding everything.
  initRecorderBar()
} else {
  window.__demostackerContentLoaded = true
  initContentScript()
}

function initContentScript() {

// Let the DemoStacker web app discover this extension so /extension-auth can
// authorize without going through the popup (which is the only path that passes
// ?ext=<id>). We reply only to same-origin page requests, and also announce once
// on load to cover the case where the page is already listening.
function announceExtId() {
  window.postMessage({ source: 'demostacker-extension', type: 'EXT_ID', extId: chrome.runtime.id }, location.origin)
}
window.addEventListener('message', (e) => {
  if (e.source === window && e.data?.source === 'demostacker-app' && e.data.type === 'EXT_WHO') announceExtId()
})
announceExtId()

// Show the on-page capture bar whenever a recording session is active.
initRecorderBar()

// Resume live network recording after a reload. The user is told to reload the app
// after starting (so the full boot is captured); recording state lives in the
// MAIN-world recorder's memory and resets on reload, so re-arm it here on load.
chrome.storage.local.get(['liveRecording'], (d) => {
  if (d.liveRecording) startLiveRecording()
})

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg.type === 'CAPTURE_SCREEN') {
    captureScreenWithFallback(msg.label)
      .then(({ screen }) => uploadScreen(screen))
      .then((result) => respond(result))
      .catch((e) => respond({ ok: false, error: e.message }))
    return true // async
  }
  // Live Capture: begin/finish recording the page's network for replay.
  if (msg.type === 'LIVE_START') {
    startLiveRecording()
    respond({ ok: true })
    return true
  }
  if (msg.type === 'LIVE_FINISH') {
    stopLiveRecording()
    // Persist the outcome to storage so the popup reflects it even if it closed
    // (its message channel dies on close, which looked like "nothing happened").
    const settle = (result) => {
      const status = result.ok ? 'Live environment captured ✓' : `Live capture failed: ${result.error || 'error'}`
      chrome.storage.local.set({ liveRecording: false, lastLiveStatus: status })
      try { respond(result) } catch { /* popup gone */ }
    }
    harvestLive()
      .then((capture) => uploadLive(capture))
      .then(settle)
      .catch((e) => settle({ ok: false, error: e.message }))
    return true // async
  }
  return undefined
})

} // initContentScript
