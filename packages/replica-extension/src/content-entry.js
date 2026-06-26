// Esbuild entry point for the content script. Listens for the capture trigger
// from the popup, runs the pipeline, and hands the screen to the background
// service worker for upload to DemoStacker.

import { captureScreen } from './capture/serialiser.js'
import { initRecorderBar } from './recorder-bar.js'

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

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg.type === 'CAPTURE_SCREEN') {
    captureScreen(msg.label)
      .then((screen) => {
        chrome.runtime.sendMessage({ type: 'UPLOAD_SCREEN', screen }, (result) => respond(result))
      })
      .catch((e) => respond({ ok: false, error: e.message }))
    return true // async
  }
  return undefined
})
