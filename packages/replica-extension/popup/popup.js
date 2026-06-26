// Popup controller. Two states: not-connected (offer the auth handshake) and
// connected (capture screens into the active demo, list this session's uploads).

const DEFAULT_APP_URL = 'https://app.demostacker.com'

const $ = (id) => document.getElementById(id)

async function getState() {
  return new Promise((resolve) => {
    chrome.storage.local.get(
      ['accessToken', 'supabaseUrl', 'activeDemoId', 'appUrl', 'user', 'sessionScreens', 'recording'],
      resolve,
    )
  })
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

// Capture the active tab's current screen.
$('capture-btn').addEventListener('click', async () => {
  const label = $('screen-label').value.trim() || 'Screen'
  setStatus('Capturing…', false)
  $('capture-btn').disabled = true
  try {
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
  await chrome.storage.local.set({ recording: true, sessionScreens: [] })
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
