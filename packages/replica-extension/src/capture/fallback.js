// Capture a screen, falling back to a screenshot when the HTML replica can't be
// reproduced — either the network budget tripped (heavy SPA, replica likely
// missing styling) or the pipeline threw outright. Returns the screen object plus
// a `mode` so callers can tailor their status message.

import { captureScreen } from './serialiser.js'
import { captureScreenshotScreen } from './screenshot.js'

export async function captureScreenWithFallback(label) {
  try {
    const screen = await captureScreen(label)
    if (!screen.budgetBlown) return { screen, mode: 'replica' }
    // Budget tripped → the replica is likely broken. Prefer a screenshot of the
    // same screen, but keep the (degraded) replica if the screenshot also fails.
    try {
      return { screen: await captureScreenshotScreen(label), mode: 'screenshot' }
    } catch {
      return { screen, mode: 'replica' }
    }
  } catch {
    // Replica pipeline threw (crash-class failure) — last resort screenshot.
    return { screen: await captureScreenshotScreen(label), mode: 'screenshot' }
  }
}
