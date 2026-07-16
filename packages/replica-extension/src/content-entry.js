// Esbuild entry point for the content script. Captures are triggered from the
// side panel (CAPTURE_SCREEN messages) or the Shift+C hotkey, grab a full-page
// screenshot (or sandbox clone), and hand it to the background service worker
// for upload as a DemoStacker `demo_steps` row.

import { captureActiveStep } from './capture/dispatch.js'
import { uploadStep } from './upload.js'

// The panel injects this script on demand (chrome.scripting) so a recording
// session can start in a tab that was already open before the extension loaded —
// without that, the page has no content script and captures only work after a
// manual refresh. Guard so a tab that DOES already have the script (normal load,
// or a second inject) doesn't double-register listeners.
if (!window.__demostackerContentLoaded) {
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

// Session-state cache. The Shift+C handler must decide *synchronously* whether
// to swallow the keystroke (preventDefault can't wait for a storage read), so
// mirror the two flags it needs and keep them fresh.
const session = { recording: false, activeDemoType: '' }
chrome.storage.local.get(['recording', 'activeDemoType'], (d) => {
  session.recording = !!d.recording
  session.activeDemoType = d.activeDemoType || ''
})
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return
  if (changes.recording) session.recording = !!changes.recording.newValue
  if (changes.activeDemoType) session.activeDemoType = changes.activeDemoType.newValue || ''
})

// Fire-and-forget capture progress for the side panel; drops silently when the
// panel is closed. Durable results still land via storage (sessionScreens), so
// a missed tick is only cosmetic.
function emitStatus(fields) {
  try {
    chrome.runtime.sendMessage({ target: 'panel', type: 'CAPTURE_STATUS', ...fields }, () => void chrome.runtime.lastError)
  } catch {
    /* extension context gone (reloaded/updated) — nothing to notify */
  }
}

// One capture at a time per page: the panel button, the Shift+C hotkey and the
// single-screen flow all funnel through here, so mashing any of them can't
// stack scroll-and-stitch runs or double-insert steps.
let captureBusy = false

async function runSessionCapture(label) {
  if (captureBusy) return { ok: false, error: 'A capture is already in progress' }
  captureBusy = true
  emitStatus({ phase: 'capturing', pct: 0 })
  try {
    const base = (label || '').trim() || document.title || location.hostname || 'Screen'
    const { sessionScreens = [] } = await chrome.storage.local.get('sessionScreens')
    const effectiveLabel = dedupeLabel(base, sessionScreens.map((s) => s.label))
    // Screenshot demos take a full-page image; sandbox demos serialise the DOM
    // into a self-contained HTML clone. captureActiveStep picks by demo type;
    // both report progress (bands stitched / assets inlined) as they go.
    const step = await captureActiveStep(effectiveLabel, (done, total) => emitStatus({ phase: 'capturing', pct: total ? done / total : 0 }))
    emitStatus({ phase: 'uploading', pct: 0 })
    // uploadStep streams the (potentially large) payload to the background over a
    // chunked Port and self-bounds with a timeout, so this always settles.
    const res = await uploadStep(step, (sent, total) => emitStatus({ phase: 'uploading', pct: total ? sent / total : 1 }))
    if (res.ok) emitStatus({ phase: 'done', warnings: step.warnings || [], stats: step.stats || null })
    else emitStatus({ phase: 'error', error: res.error || 'Upload failed' })
    return { ...res, warnings: step.warnings || [], stats: step.stats || null }
  } catch (e) {
    emitStatus({ phase: 'error', error: e.message })
    return { ok: false, error: e.message }
  } finally {
    captureBusy = false
  }
}

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg.type === 'CAPTURE_SCREEN') {
    runSessionCapture(msg.label).then(respond)
    return true // async
  }
  return undefined
})

// Shift+C captures without moving the mouse, so hover-only UI (tooltips,
// cursor-anchored labels) survives into the shot — the whole reason a click
// target on the page or in the panel isn't enough. Capture phase, so a page's
// own hotkeys don't swallow it mid-session; outside a session we touch nothing.
window.addEventListener(
  'keydown',
  (e) => {
    if (e.code !== 'KeyC' || !e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.repeat || e.isComposing) return
    if (!session.recording) return
    const target = e.composedPath ? e.composedPath()[0] : e.target
    if (isTypingTarget(target)) return
    e.preventDefault()
    e.stopPropagation()
    if (session.activeDemoType === 'video') {
      // Video sessions snapshot the live recording stream (offscreen doc or the
      // panel's relay <video>) — background routes by mode. Feedback shows in
      // the panel's sequence list; nothing is drawn on the page (it would be
      // baked into the recording).
      chrome.runtime.sendMessage({ type: 'VIDEO_SNAPSHOT', label: '' }, () => void chrome.runtime.lastError)
    } else if (!captureBusy) {
      runSessionCapture('')
    }
  },
  true,
)

// Many apps keep one <title> across every route, so a session's captures would
// all share a name. Number the repeats: "Dashboard", "Dashboard · 2", …
function dedupeLabel(base, existing) {
  const stem = base.replace(/ · \d+$/, '')
  const taken = existing.filter((l) => (l || '').replace(/ · \d+$/, '') === stem).length
  return taken ? `${stem} · ${taken + 1}` : base
}

// composedPath resolves the real target inside shadow DOM, where e.target is
// retargeted to the host and would hide that the user is typing in a field.
function isTypingTarget(t) {
  if (!t || !t.tagName) return false
  return t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable
}

} // initContentScript
