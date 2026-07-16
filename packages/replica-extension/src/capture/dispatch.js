// Picks the capture method for the active demo. Sandbox demos serialise the DOM to
// a self-contained HTML clone; everything else takes a full-page screenshot. The
// active demo's type is stored in chrome.storage.local (set on demo creation or the
// auth handshake), so every capture trigger (panel message, Shift+C) branches here.

import { captureScreenshotStep } from './screenshot.js'
import { captureSandboxStep } from './sandbox.js'

export async function captureActiveStep(label, onProgress) {
  const { activeDemoType } = await chrome.storage.local.get(['activeDemoType'])
  if (activeDemoType === 'sandbox') return captureSandboxStep(label, onProgress)
  return captureScreenshotStep(label, onProgress)
}
