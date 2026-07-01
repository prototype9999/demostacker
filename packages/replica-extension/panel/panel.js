// Side-panel controller. Unlike the old popup, the panel is persistent — it stays
// docked while the user browses and must never show stale state, so every flow ends
// in a view transition (re-render) rather than window.close(). Views:
//   connect  — not connected: offer the auth handshake
//   picker   — connected, choosing a target: New demo (type pill) or Add to existing
//   ready    — connected with a target: start a session or grab a single screen
//   recording— a session is live: watch the list grow, stop & review
//   review   — session stopped: success summary, add one more, open in DemoStacker
// State lives in chrome.storage.local (shared with background + the on-page bar);
// storage.onChanged drives re-renders so the panel tracks captures in real time.

const DEFAULT_APP_URL = 'https://app.demostacker.com'
const VERSION = 'v' + chrome.runtime.getManifest().version
const app = document.getElementById('app')

// In-memory UI state (survives re-renders; not persisted — the panel outlives it).
const ui = {
  screen: null, // null (auto) | 'picker' | 'review'
  pickerMode: 'new', // 'new' | 'existing'
  pickerType: 'standard', // 'standard' | 'video' | 'sandbox'
  captureMode: 'session', // 'session' | 'single'
  demos: null, // cached list for "Add to existing"
  demosLoading: false,
  newName: '',
  singleLabel: '',
  error: '',
}

async function getState() {
  return new Promise((resolve) => {
    chrome.storage.local.get(
      ['accessToken', 'supabaseUrl', 'activeDemoId', 'activeDemoType', 'appUrl', 'user', 'sessionScreens', 'recording', 'resizePreset'],
      resolve,
    )
  })
}

/* ---------------- icons (inline SVG) ---------------- */
const ic = (p, o = {}) =>
  `<svg width="${o.s || 16}" height="${o.s || 16}" viewBox="0 0 24 24" fill="${o.fill || 'none'}" stroke="${o.fill ? 'none' : 'currentColor'}" stroke-width="${o.w || 2}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`
const icoConnect = ic('<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>', { s: 28, w: 1.8 })
const icoLogin = ic('<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>', { s: 17 })
const icoLock = ic('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', { s: 12 })
const icoStack = ic('<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="m3 13 9 5 9-5"/>', { s: 18, w: 1.8 })
const icoChevron = ic('<path d="m6 9 6 6 6-6"/>', { s: 16, w: 2.2 })
const icoCamera = ic('<path d="M3 7h3l2-3h8l2 3h3v13H3z"/><circle cx="12" cy="13" r="3.5"/>', { s: 15 })
const icoInfo = ic('<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>', { s: 13, w: 1.9 })
const icoStop = ic('<rect x="6" y="6" width="12" height="12" rx="2"/>', { s: 14, fill: 'currentColor' })
const icoExternal = ic('<path d="M7 17 17 7M9 7h8v8"/>', { s: 14 })
const icoCheck = ic('<path d="M20 6 9 17l-5-5"/>', { s: 12, w: 3 })
const icoImage = ic('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 21"/>', { s: 15, w: 1.6 })
const icoBack = ic('<path d="m15 18-6-6 6-6"/>', { s: 16, w: 2.2 })

/* ---------------- helpers ---------------- */
function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}
const escapeAttr = escapeHtml

function demoTypeLabel(t) {
  return t === 'video' ? 'Video Mix' : t === 'sandbox' ? 'Sandbox' : t === 'replica' ? 'Clone' : 'Standard'
}
function typeHint(t) {
  if (t === 'video') return 'Video Mix — full-page stills with timeline callouts. Add clips in the editor after capturing.'
  if (t === 'sandbox') return 'Sandbox — an editable HTML clone of the live page. Text and numbers stay editable after capture.'
  return 'Standard — a clickable, step-by-step walkthrough built from full-page screenshots.'
}
function timeAgo(ts) {
  const t = typeof ts === 'number' ? ts : Date.parse(ts)
  if (!t || Number.isNaN(t)) return ''
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000))
  if (s < 5) return 'just now'
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  return `${Math.floor(m / 60)}h ago`
}

/* ---------------- view fragments ---------------- */
function header(view, s) {
  const connected = !!(s.accessToken && s.supabaseUrl)
  const recording = !!s.recording
  let badge
  if (recording) badge = `<span class="conn conn-rec"><span class="d"></span>REC</span>`
  else if (connected) badge = `<span class="conn conn-on"><span class="d"></span>Connected</span>`
  else badge = `<span class="conn conn-off"><span class="d"></span>Not connected</span>`
  const sub = connected && s.user?.email ? escapeHtml(s.user.email) : 'DemoStacker capture'
  const back = view === 'picker' && s.activeDemoId ? `<button class="iconbtn" data-act="picker-back" title="Back">${icoBack}</button>` : ''
  return `<div class="phead">
    <img class="logo" src="../icons/icon-48.png" alt="" />
    <div class="grow"><div class="title">DemoStacker <span style="font-size:10px;color:var(--text-dim);font-weight:600;">${VERSION}</span></div><div class="sub">${sub}</div></div>
    ${back}${badge}
  </div>`
}

function resizeSelect(s) {
  const cur = s.resizePreset || ''
  const opts = [
    ['', 'Current window size'],
    ['1920x1080', 'Desktop — 1920 × 1080'],
    ['1440x900', 'Laptop — 1440 × 900'],
    ['1366x768', 'Laptop — 1366 × 768'],
    ['1280x800', 'Small laptop — 1280 × 800'],
    ['768x1024', 'Tablet — 768 × 1024'],
  ]
    .map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`)
    .join('')
  return `<select class="fld" id="resize-preset">${opts}</select>`
}

function screenList(screens, opts = {}) {
  if (!screens.length) return `<div class="empty">No screens captured yet.</div>`
  const arr = opts.reverse ? screens.slice().reverse() : screens
  return arr
    .map((sc, i) => {
      const n = opts.reverse ? screens.length - i : i + 1
      const idx = String(n).padStart(2, '0')
      const top = i === 0
      const fresh = opts.freshTop && top
      const cls = fresh ? 'srow fresh' : 'srow'
      const right = fresh ? `<span class="newtag">NEW</span>` : `<span class="tick">${icoCheck}</span>`
      return `<div class="${cls}">
        <span class="idx">${idx}</span>
        <span class="sthumb">${icoImage}</span>
        <span class="grow"><span class="sname">${escapeHtml(sc.label || 'Screen')}</span><span class="smeta">${timeAgo(sc.capturedAt)}</span></span>
        ${right}
      </div>`
    })
    .join('')
}

function viewConnect() {
  return `<div class="hero">
    <span class="badge">${icoConnect}</span>
    <h1>Connect to DemoStacker</h1>
    <p>Sign in to pick the demo you're building, then capture screens straight from any app — without leaving the tab.</p>
    <button class="capbtn" data-act="connect">${icoLogin}Connect DemoStacker</button>
    <span class="foothint">${icoLock}Opens a secure sign-in tab</span>
  </div>
  <div class="foot" style="align-items:center;">
    <span class="status" style="text-align:center;">The panel stays docked while you browse — reopen it any time from the toolbar.</span>
  </div>`
}

function viewReady(s) {
  const screens = s.sessionScreens || []
  const target = escapeHtml(s.user?.demoTitle || 'your demo')
  const typeName = demoTypeLabel(s.activeDemoType)
  const mode = ui.captureMode
  const primary =
    mode === 'session'
      ? `<button class="capbtn" data-act="start-session"><span style="width:11px;height:11px;border-radius:999px;background:#fff;"></span>Start recording</button>
         <div class="hint">${icoInfo}Capture each screen as you click through the app — grab them from the bar that appears on the page.</div>`
      : `<input class="fld" id="single-label" placeholder="Screen label (e.g. Dashboard)" value="${escapeAttr(ui.singleLabel)}" />
         <button class="capbtn" data-act="capture-single">${icoCamera}Capture screen</button>`
  return `<div class="psec">
    <div>
      <div class="eyebrow" style="margin-bottom:8px;">Uploading to</div>
      <button class="democard" data-act="open-picker">
        <span class="demoic">${icoStack}</span>
        <span class="grow"><span class="demoname">${target}</span><span class="demometa">${typeName} · tap to switch or start a new demo</span></span>
        ${icoChevron}
      </button>
    </div>
    <div>
      <div class="eyebrow" style="margin-bottom:6px;">Capture size</div>
      ${resizeSelect(s)}
    </div>
    <div class="seg">
      <button class="${mode === 'session' ? 'on' : ''}" data-act="mode-session"><span style="width:7px;height:7px;border-radius:999px;background:var(--rec);"></span>Record session</button>
      <button class="${mode === 'single' ? 'on' : ''}" data-act="mode-single">${icoCamera}Single screen</button>
    </div>
    ${primary}
    <div id="cap-status" class="status ${ui.error ? 'error' : ''}">${escapeHtml(ui.error)}</div>
  </div>
  <div class="psec" style="padding-top:0;padding-bottom:8px;gap:0;">
    <div class="divider" style="margin-bottom:12px;"></div>
    <div class="row"><span class="eyebrow">This session</span><span class="count">${screens.length}</span></div>
  </div>
  <div class="scroll">${screenList(screens)}</div>
  <div class="foot">
    <button class="ghostbtn" data-act="open-editor">Open in DemoStacker${icoExternal}</button>
    <button class="linky" data-act="disconnect" style="align-self:center;">Disconnect</button>
  </div>`
}

function viewPicker(s) {
  const mode = ui.pickerMode
  return `<div class="psec">
    <div class="seg">
      <button class="${mode === 'new' ? 'on' : ''}" data-act="pmode-new">New demo</button>
      <button class="${mode === 'existing' ? 'on' : ''}" data-act="pmode-existing">Add to existing</button>
    </div>
  </div>
  ${mode === 'new' ? pickerNew() : pickerExisting()}`
}

function pickerNew() {
  const t = ui.pickerType
  const pill = (v, l) => `<button class="${t === v ? 'on' : ''}" data-act="type-${v}">${l}</button>`
  return `<div class="psec" style="padding-top:0;">
    <div class="eyebrow">Demo type</div>
    <div class="seg">${pill('standard', 'Standard')}${pill('video', 'Video')}${pill('sandbox', 'Sandbox')}</div>
    <div class="hint">${icoInfo}${typeHint(t)}</div>
    <input class="fld" id="new-name" placeholder="Demo name (e.g. Q3 walkthrough)" value="${escapeAttr(ui.newName)}" />
    <button class="capbtn" data-act="create"><span style="width:11px;height:11px;border-radius:999px;background:#fff;"></span>Create &amp; record</button>
    <div id="cap-status" class="status ${ui.error ? 'error' : ''}">${escapeHtml(ui.error)}</div>
  </div>`
}

function pickerExisting() {
  let list
  if (ui.demosLoading) list = `<div class="empty">Loading your demos…</div>`
  else if (ui.error) list = `<div class="empty" style="color:var(--rose);">${escapeHtml(ui.error)}</div>`
  else if (!ui.demos || ui.demos.length === 0) list = `<div class="empty">No demos yet — create one under “New demo”.</div>`
  else
    list = ui.demos
      .map(
        (d) => `<button class="democard" data-act="pick-existing" data-id="${escapeAttr(d.id)}" data-type="${escapeAttr(d.demo_type || 'standard')}" data-title="${escapeAttr(d.title || 'Untitled demo')}">
        <span class="demoic">${icoStack}</span>
        <span class="grow"><span class="demoname">${escapeHtml(d.title || 'Untitled demo')}</span></span>
        <span class="type-badge type-${escapeAttr(d.demo_type || 'standard')}">${demoTypeLabel(d.demo_type)}</span>
      </button>`,
      )
      .join('')
  return `<div class="scroll">${list}</div>`
}

function viewRecording(s) {
  const screens = s.sessionScreens || []
  return `<div class="psec" style="padding-bottom:6px;">
    <div class="banner banner-rec">
      <span class="pulse"></span>
      <div class="grow"><div class="bt">Recording your session</div><div class="bs">Capture each screen from the bar on the page</div></div>
    </div>
    <div class="row"><span class="eyebrow">This session</span><span class="count">${screens.length}</span></div>
  </div>
  <div class="scroll">${screenList(screens, { reverse: true })}</div>
  <div class="foot">
    <button class="navbtn" data-act="stop">${icoStop}Stop &amp; review</button>
    <button class="ghostbtn" data-act="capture-single">${icoCamera}Capture a single screen</button>
  </div>`
}

function viewReview(s) {
  const screens = s.sessionScreens || []
  return `<div class="psec" style="padding-bottom:6px;">
    <div class="banner banner-ok">
      <span class="okmark">${icoCheck}</span>
      <div class="grow"><div class="bt">Session captured · ${screens.length} ${screens.length === 1 ? 'screen' : 'screens'}</div><div class="bs">Review and edit in DemoStacker</div></div>
    </div>
    <div>
      <div class="eyebrow" style="margin-bottom:8px;">Add a single screen</div>
      <div class="row">
        <input class="fld grow" id="single-label" placeholder="Name a screen to grab manually…" value="${escapeAttr(ui.singleLabel)}" />
        <button class="iconsend" data-act="capture-single">${icoCamera}</button>
      </div>
    </div>
    <div class="row"><span class="eyebrow">This session</span><span class="count">${screens.length}</span></div>
    <div id="cap-status" class="status ${ui.error ? 'error' : ''}">${escapeHtml(ui.error)}</div>
  </div>
  <div class="scroll">${screenList(screens, { reverse: true, freshTop: true })}</div>
  <div class="foot">
    <button class="navbtn" data-act="open-editor">Open in DemoStacker${icoExternal}</button>
    <button class="ghostbtn" data-act="new-session">Start a new capture</button>
  </div>`
}

/* ---------------- render ---------------- */
async function render() {
  const s = await getState()
  const connected = !!(s.accessToken && s.supabaseUrl)
  let view
  if (!connected) view = 'connect'
  else if (s.recording) view = 'recording'
  else if (ui.screen === 'picker' || !s.activeDemoId) view = 'picker'
  else if (ui.screen === 'review') view = 'review'
  else view = 'ready'

  let body
  if (view === 'connect') body = viewConnect()
  else if (view === 'recording') body = viewRecording(s)
  else if (view === 'picker') body = viewPicker(s)
  else if (view === 'review') body = viewReview(s)
  else body = viewReady(s)

  app.innerHTML = header(view, s) + body
}

function setStatus(msg, isError, isWarn) {
  const el = document.getElementById('cap-status')
  if (el) {
    el.textContent = msg
    el.title = isWarn ? msg : ''
    el.className = `status ${isError ? 'error' : isWarn ? 'warn' : ''}`
  }
}

/* ---------------- shared actions (ported from popup) ---------------- */
async function applyResize() {
  const el = document.getElementById('resize-preset')
  const preset = el ? el.value : ''
  if (preset) chrome.storage.local.set({ resizePreset: preset })
  const use = preset || (await getState()).resizePreset || ''
  if (!use) return
  const [width, height] = use.split('x').map(Number)
  if (!width || !height) return
  await new Promise((resolve) => chrome.runtime.sendMessage({ type: 'RESIZE_WINDOW', width, height }, () => resolve()))
  await new Promise((r) => setTimeout(r, 450))
}

async function injectContentScript() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id) return
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] })
  } catch {
    /* restricted page (chrome://, Web Store, PDF) — capture bar can't mount there */
  }
}

/* ---------------- action handlers ---------------- */
async function connect() {
  const base = ((await getState()).appUrl || DEFAULT_APP_URL).replace(/\/$/, '')
  chrome.tabs.create({ url: `${base}/extension-auth/?ext=${chrome.runtime.id}` })
}

function createDemo() {
  const name = (document.getElementById('new-name')?.value || '').trim()
  ui.newName = name
  const btn = document.querySelector('[data-act="create"]')
  if (btn) btn.disabled = true
  setStatus('Creating…', false)
  chrome.runtime.sendMessage({ type: 'CREATE_DEMO', name, demoType: ui.pickerType }, async (resp) => {
    if (chrome.runtime.lastError || !resp?.ok) {
      if (btn) btn.disabled = false
      ui.error = resp?.error || chrome.runtime.lastError?.message || 'Could not create demo'
      setStatus(ui.error, true)
      return
    }
    // background stored activeDemoId/activeDemoType/user.demoTitle; drop into a session.
    ui.newName = ''
    ui.error = ''
    ui.screen = null
    await applyResize()
    await chrome.storage.local.set({ recording: true, sessionScreens: [] })
    await injectContentScript()
    // storage.onChanged re-renders into the recording view.
  })
}

async function pickExisting(id, type, title) {
  const { user } = await chrome.storage.local.get('user')
  await chrome.storage.local.set({
    activeDemoId: id,
    activeDemoType: type || 'standard',
    sessionScreens: [],
    user: { ...(user || {}), demoTitle: title },
  })
  ui.screen = null
  ui.error = ''
  render()
}

async function startSession() {
  await applyResize()
  await chrome.storage.local.set({ recording: true, sessionScreens: [] })
  await injectContentScript()
}

async function captureSingle() {
  const el = document.getElementById('single-label')
  ui.singleLabel = el ? el.value : ''
  const label = (ui.singleLabel || '').trim() || 'Screen'
  setStatus('Capturing…', false)
  try {
    await applyResize()
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id) throw new Error('No active tab')
    await injectContentScript()
    chrome.tabs.sendMessage(tab.id, { type: 'CAPTURE_SCREEN', label }, (result) => {
      if (chrome.runtime.lastError) {
        setStatus('Reload the page and try again.', true)
        return
      }
      if (result?.ok) {
        // Sandbox captures can come back with plain-language notes (canvas charts,
        // cross-origin frames, blocked styling). Show the first as an amber warning
        // so the user knows the clone may not look complete; it still saved.
        const warnings = Array.isArray(result.warnings) ? result.warnings : []
        if (warnings.length) setStatus(`Captured ✓ — ${warnings[0]}`, false, true)
        else setStatus('Captured ✓', false)
        ui.singleLabel = ''
        const l = document.getElementById('single-label')
        if (l) l.value = ''
      } else setStatus(result?.error || 'Capture failed', true)
    })
  } catch (e) {
    setStatus(e.message, true)
  }
}

async function stopSession() {
  await chrome.storage.local.set({ recording: false })
  ui.screen = 'review'
  render()
}

async function openEditor() {
  const { appUrl, activeDemoId } = await getState()
  const base = (appUrl || DEFAULT_APP_URL).replace(/\/$/, '')
  chrome.tabs.create({ url: `${base}/studio/edit/?id=${activeDemoId}` })
}

async function disconnect() {
  await chrome.storage.local.remove(['accessToken', 'refreshToken', 'expiresAt', 'activeDemoId', 'activeDemoType', 'sessionScreens', 'user'])
  ui.screen = null
  ui.error = ''
  render()
}

function loadDemos() {
  ui.demosLoading = true
  ui.error = ''
  render()
  chrome.runtime.sendMessage({ type: 'LIST_DEMOS' }, (resp) => {
    ui.demosLoading = false
    if (chrome.runtime.lastError || !resp?.ok) {
      ui.error = resp?.error || chrome.runtime.lastError?.message || 'Could not load demos'
      ui.demos = []
    } else {
      ui.demos = Array.isArray(resp.demos) ? resp.demos : []
      ui.error = ''
    }
    render()
  })
}

/* ---------------- event delegation (attached once) ---------------- */
app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]')
  if (!el) return
  const act = el.dataset.act
  switch (act) {
    case 'connect': return connect()
    case 'open-picker': ui.screen = 'picker'; ui.pickerMode = 'new'; ui.error = ''; return render()
    case 'picker-back': ui.screen = null; ui.error = ''; return render()
    case 'pmode-new': ui.pickerMode = 'new'; ui.error = ''; return render()
    case 'pmode-existing': ui.pickerMode = 'existing'; ui.error = ''; if (!ui.demos) return loadDemos(); return render()
    case 'type-standard': ui.pickerType = 'standard'; return render()
    case 'type-video': ui.pickerType = 'video'; return render()
    case 'type-sandbox': ui.pickerType = 'sandbox'; return render()
    case 'create': return createDemo()
    case 'pick-existing': return pickExisting(el.dataset.id, el.dataset.type, el.dataset.title)
    case 'mode-session': ui.captureMode = 'session'; ui.error = ''; return render()
    case 'mode-single': ui.captureMode = 'single'; ui.error = ''; return render()
    case 'start-session': return startSession()
    case 'capture-single': return captureSingle()
    case 'stop': return stopSession()
    case 'open-editor': return openEditor()
    case 'new-session': ui.screen = 'picker'; ui.pickerMode = 'new'; ui.error = ''; return render()
    case 'disconnect': return disconnect()
    default: return undefined
  }
})

app.addEventListener('input', (e) => {
  if (e.target.id === 'new-name') ui.newName = e.target.value
  else if (e.target.id === 'single-label') ui.singleLabel = e.target.value
})

app.addEventListener('change', (e) => {
  if (e.target.id === 'resize-preset') chrome.storage.local.set({ resizePreset: e.target.value })
})

// Re-render on any shared-state change (token stored by the handshake, a screen
// uploaded by the on-page bar, the recording flag flipping). Transition to the
// review view when a recording ends — including a stop triggered from the on-page
// bar rather than the panel.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return
  if (changes.recording) {
    const { oldValue, newValue } = changes.recording
    if (oldValue && !newValue) ui.screen = 'review'
    else if (!oldValue && newValue) ui.screen = null
  }
  render()
})

render()
