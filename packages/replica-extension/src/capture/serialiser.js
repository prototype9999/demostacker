// Orchestrates the full capture pipeline. Waits for the page (and any runtime
// CSS-in-JS) to settle, clones the document, inlines styles and assets, strips
// behaviour, injects the demo runtime, and returns a self-contained screen.

import { inlineAllCSS } from './css-inliner.js'
import { inlineAllAssets } from './asset-inliner.js'
import { stripScripts } from './script-stripper.js'
import { injectDemoRuntime } from './demo-runtime.js'

export async function captureScreen(label) {
  await waitForIdle()

  const clone = document.documentElement.cloneNode(true)

  await inlineAllCSS(clone)
  await inlineAllAssets(clone)
  stripScripts(clone)
  injectDemoRuntime(clone)

  const screenId = `screen-${Date.now()}`
  clone.setAttribute('data-replica-screen', screenId)

  return {
    id: screenId,
    label,
    html: '<!DOCTYPE html>\n' + clone.outerHTML,
    capturedAt: new Date().toISOString(),
    baseUrl: location.href,
  }
}

function waitForIdle() {
  return new Promise((resolve) => {
    if (document.readyState === 'complete') {
      setTimeout(resolve, 500)
    } else {
      window.addEventListener('load', () => setTimeout(resolve, 500))
    }
  })
}
