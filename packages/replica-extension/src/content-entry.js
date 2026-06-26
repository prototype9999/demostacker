// Esbuild entry point for the content script. Listens for the capture trigger
// from the popup, runs the pipeline, and hands the screen to the background
// service worker for upload to DemoStacker.

import { captureScreen } from './capture/serialiser.js'
import { initRecorderBar } from './recorder-bar.js'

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
