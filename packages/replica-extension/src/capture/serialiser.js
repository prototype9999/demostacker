// Orchestrates the full capture pipeline. Waits for the page (and any runtime
// CSS-in-JS) to settle, clones the document, inlines styles and assets, strips
// behaviour, injects the demo runtime, and returns a self-contained screen.

import { inlineAllCSS } from './css-inliner.js'
import { inlineAllAssets } from './asset-inliner.js'
import { stripScripts } from './script-stripper.js'
import { injectDemoRuntime } from './demo-runtime.js'
import { createBudget } from './net.js'

export async function captureScreen(label) {
  await waitForIdle()

  const clone = document.documentElement.cloneNode(true)

  // One shared budget bounds all asset/CSS network work: on a heavy SPA it trips
  // (deadline or too many failures), cancels in-flight fetches, and finishes the
  // capture with whatever was gathered instead of hanging until the tab crashes.
  const budget = createBudget()
  await inlineAllCSS(clone, budget)
  await inlineAllAssets(clone, budget)
  stripScripts(clone)
  injectDemoRuntime(clone)

  const screenId = `screen-${Date.now()}`
  clone.setAttribute('data-replica-screen', screenId)

  const html = '<!DOCTYPE html>\n' + clone.outerHTML

  // Last-resort guard. Captures stream to Storage in chunks, so the old 64 MiB
  // message ceiling is gone — but the `media` bucket still has a per-file limit.
  // Fail fast with a clear, actionable message instead of a doomed upload.
  const bytes = new Blob([html]).size
  if (bytes > MAX_SCREEN_BYTES) {
    throw new Error(
      `Screen too large (${Math.round(bytes / (1024 * 1024))} MB). ` +
        'Try a smaller viewport or capturing fewer panels at once.',
    )
  }

  return {
    id: screenId,
    label,
    html,
    capturedAt: new Date().toISOString(),
    baseUrl: location.href,
    // True when the network budget tripped — the replica is likely missing
    // styling, so the caller may prefer a screenshot of this screen instead.
    budgetBlown: budget.blown,
  }
}

// Just under the media bucket's 200 MB per-file limit (see the replica html-storage
// migration); leaves headroom for the metadata round-trip.
export const MAX_SCREEN_BYTES = 190 * 1024 * 1024

function waitForIdle() {
  return new Promise((resolve) => {
    if (document.readyState === 'complete') {
      setTimeout(resolve, 500)
    } else {
      window.addEventListener('load', () => setTimeout(resolve, 500))
    }
  })
}
