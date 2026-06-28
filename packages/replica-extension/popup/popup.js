// Popup controller. Two states: not-connected (offer the auth handshake) and
// connected (capture screens into the active demo, list this session's uploads).

const DEFAULT_APP_URL = 'https://app.demostacker.com'

const $ = (id) => document.getElementById(id)

// Show the running extension version in the header, sourced from the manifest so
// it always matches the loaded build.
$('ext-version').textContent = 'v' + chrome.runtime.getManifest().version

async function getState() {
  return new Promise((resolve) => {
    chrome.storage.local.get(
      ['accessToken', 'supabaseUrl', 'activeDemoId', 'appUrl', 'user', 'sessionScreens', 'recording', 'resizePreset'],
      resolve,
    )
  })
}

// Resize the active browser window to the chosen capture preset, so the page
// reflows to a desktop layout before we grab it. No-op when "Current window size"
// is selected. Returns once the resize has settled.
async function applyResize() {
  const preset = $('resize-preset').value
  if (!preset) return
  const [width, height] = preset.split('x').map(Number)
  if (!width || !height) return
  await new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'RESIZE_WINDOW', width, height }, () => resolve())
  })
  // Give the page a beat to reflow at the new width before any capture.
  await new Promise((r) => setTimeout(r, 450))
}

// Inject the content script into the active tab on demand. Tabs that were already
// open when the extension loaded (or updated) have no content script, so flipping
// the recording flag alone wouldn't surface the capture bar until a manual refresh.
// The script self-guards against double-init, so injecting an already-scripted tab
// is harmless.
async function injectContentScript() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id) return
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] })
  } catch {
    /* restricted page (chrome://, Web Store, PDF viewer) — capture bar can't mount there */
  }
}

function render(state) {
  const connected = !!(state.accessToken && state.supabaseUrl && state.activeDemoId)
  $('conn-badge').textContent = connected ? 'Connected' : 'Not connected'
  $('conn-badge').className = `badge ${connected ? 'on' : 'off'}`
  $('view-disconnected').classList.toggle('hide', connected)
  $('view-connected').classList.toggle('hide', !connected)

  if (connected) {
    const name = state.user?.demoTitle || state.user?.email || 'your demo'
    $('demo-name').textContent = name
    // Restore the last-used capture size.
    if (state.resizePreset != null && $('resize-preset').value !== state.resizePreset) {
      $('resize-preset').value = state.resizePreset
    }
    const recording = !!state.recording
    $('idle-controls').classList.toggle('hide', recording)
    $('recording-controls').classList.toggle('hide', !recording)
    const screens = state.sessionScreens || []
    $('screen-count').textContent = String(screens.length)
    $('screen-list').innerHTML = screens
      .map((s) => `<div class="screen-item"><span class="dot"></span><span>${escapeHtml(s.label || 'Screen')}</span></div>`)
      .join('')
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

async function refresh() {
  render(await getState())
}

// Connect → open the DemoStacker handshake page, passing this extension's id.
$('connect-btn').addEventListener('click', async () => {
  const { appUrl } = await getState()
  const base = appUrl || DEFAULT_APP_URL
  chrome.tabs.create({ url: `${base.replace(/\/$/, '')}/extension-auth/?ext=${chrome.runtime.id}` })
})

// Remember the capture-size choice across popup opens.
$('resize-preset').addEventListener('change', () => {
  chrome.storage.local.set({ resizePreset: $('resize-preset').value })
})

// Create a new demo (name + type) from the extension, then drop straight into a
// recording session for it (Storylane-style "record new demo").
$('create-demo-btn').addEventListener('click', async () => {
  const name = $('new-demo-name').value.trim()
  const demoType = $('new-demo-type').value
  $('create-demo-btn').disabled = true
  setCreateStatus('Creating…', false)
  chrome.runtime.sendMessage({ type: 'CREATE_DEMO', name, demoType }, async (resp) => {
    $('create-demo-btn').disabled = false
    if (chrome.runtime.lastError || !resp?.ok) {
      setCreateStatus(resp?.error || chrome.runtime.lastError?.message || 'Could not create demo', true)
      return
    }
    setCreateStatus('Created ✓', false)
    $('new-demo-name').value = ''
    await applyResize()
    await chrome.storage.local.set({ recording: true, sessionScreens: [] })
    await injectContentScript()
    window.close()
  })
})

function setCreateStatus(msg, isError) {
  const el = $('create-status')
  el.textContent = msg
  el.className = `status ${isError ? 'error' : ''}`
}

// Capture the active tab's current screen.
$('capture-btn').addEventListener('click', async () => {
  const label = $('screen-label').value.trim() || 'Screen'
  setStatus('Capturing…', false)
  $('capture-btn').disabled = true
  try {
    await applyResize()
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id) throw new Error('No active tab')
    chrome.tabs.sendMessage(tab.id, { type: 'CAPTURE_SCREEN', label }, (result) => {
      $('capture-btn').disabled = false
      if (chrome.runtime.lastError) {
        setStatus('Reload the page and try again.', true)
        return
      }
      if (result?.ok) {
        setStatus('Captured ✓', false)
        $('screen-label').value = ''
        refresh()
      } else {
        setStatus(result?.error || 'Capture failed', true)
      }
    })
  } catch (e) {
    $('capture-btn').disabled = false
    setStatus(e.message, true)
  }
})

// Start a recording session: reset the session list and flip the flag so the
// content script shows the on-page capture bar.
$('start-session-btn').addEventListener('click', async () => {
  await applyResize()
  await chrome.storage.local.set({ recording: true, sessionScreens: [] })
  // Surface the capture bar immediately, even on a tab that predates the extension.
  await injectContentScript()
  window.close()
})

$('stop-session-btn').addEventListener('click', async () => {
  await chrome.storage.local.set({ recording: false })
  refresh()
})

$('open-editor').addEventListener('click', async () => {
  const { appUrl, activeDemoId } = await getState()
  const base = (appUrl || DEFAULT_APP_URL).replace(/\/$/, '')
  chrome.tabs.create({ url: `${base}/studio/edit/?id=${activeDemoId}` })
})

$('disconnect-btn').addEventListener('click', async () => {
  await chrome.storage.local.remove(['accessToken', 'activeDemoId', 'sessionScreens', 'user'])
  refresh()
})

function setStatus(msg, isError) {
  const el = $('capture-status')
  el.textContent = msg
  el.className = `status ${isError ? 'error' : ''}`
}

// Re-render when the background stores a new token / session screen.
chrome.storage.onChanged.addListener(refresh)
refresh()
