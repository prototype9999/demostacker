// Side-panel controller. Unlike the old popup, the panel is persistent — it stays
// docked while the user browses and must never show stale state, so every flow ends
// in a view transition (re-render) rather than window.close(). Views:
//   connect  — not connected: offer the auth handshake
//   picker   — connected, choosing a target: New demo (type pill) or Add to existing
//   ready    — connected with a target: start a session or grab a single screen
//   recording— a session is live: capture screens from here (button or Shift+C
//              on the page), watch the list grow, stop & review
//   videorec — a Video Mix session is live: elapsed timer, capture clip /
//              screenshot buttons, and the growing clip+screenshot sequence.
//              The tab is recorded as real video (offscreen doc, driven by
//              background.js).
//   videoingest — the recording is being saved: upload/steps progress, retry
//   review   — session stopped: success summary, add one more, open in DemoStacker
// The panel is the only capture UI — nothing is drawn on the page itself, so no
// control can ever leak into a screenshot, clone, or recording.
// State lives in chrome.storage.local (shared with background + content scripts);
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
  video: null, // cache for the live-recording ticker: { startedAt, tabId, openIn }
  // Live per-capture feedback for the recording view (fed by CAPTURE_STATUS
  // broadcasts from the content script). Kept here — not in storage — so any
  // storage-driven re-render mid-capture repaints the same status.
  capture: idleCapture(),
}

function idleCapture() {
  return { inFlight: false, pct: 0, msg: '', warn: false, error: false, title: '' }
}

async function getState() {
  return new Promise((resolve) => {
    chrome.storage.local.get(
      ['accessToken', 'supabaseUrl', 'activeDemoId', 'activeDemoType', 'appUrl', 'user', 'sessionScreens', 'recording', 'resizePreset', 'videoSession', 'videoIngest'],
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
const icoClip = ic('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 10h4M3 14h4M17 10h4M17 14h4"/>', { s: 15, w: 1.7 })
const icoAlert = ic('<path d="m10.3 3.9-8.2 14a2 2 0 0 0 1.7 3h16.4a2 2 0 0 0 1.7-3l-8.2-14a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>', { s: 26, w: 1.8 })

/* ---------------- helpers ---------------- */
function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}
const escapeAttr = escapeHtml

// Keycap badge rendered inside capture buttons so the shortcut is
// discoverable right where the click would happen.
function kbd(keys) {
  return `<span class="kbd">${keys}</span>`
}

function demoTypeLabel(t) {
  return t === 'video' ? 'Video Mix' : t === 'sandbox' ? 'Sandbox' : t === 'replica' ? 'Clone' : 'Standard'
}
function typeHint(t) {
  if (t === 'video') return 'Video Mix — records the tab as video. Mark clips and grab screenshots as you go, then fine-tune everything in the editor.'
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
  const isVideo = s.activeDemoType === 'video'
  const sessionHint = isVideo
    ? 'Records this tab as video — mark clips and grab screenshots from this panel as you go.'
    : 'Capture each screen as you click through the app — from this panel, or by pressing Shift+C on the page.'
  const primary =
    mode === 'session'
      ? `<button class="capbtn" data-act="start-session"><span style="width:11px;height:11px;border-radius:999px;background:#fff;"></span>Start recording</button>
         <div class="hint">${icoInfo}${sessionHint}</div>`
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

// Like viewVideoRecording, the panel is the whole capture UI: the primary
// button (or Shift+C on the page) grabs a screen, and the status/progress line
// mirrors what the content script reports over CAPTURE_STATUS. Rendering the
// status from ui.capture (not transient DOM writes) keeps mid-capture feedback
// intact when a storage change re-renders the view.
function viewRecording(s) {
  const screens = s.sessionScreens || []
  const cap = ui.capture
  const pct = Math.round(Math.min(1, Math.max(0, cap.pct)) * 100)
  return `<div class="psec" style="padding-bottom:6px;">
    <div class="banner banner-rec">
      <span class="pulse"></span>
      <div class="grow"><div class="bt">Recording your session</div><div class="bs">Capture screens from this panel — or press Shift+C on the page</div></div>
    </div>
    <button class="capbtn" data-act="session-shot" ${cap.inFlight ? 'disabled' : ''}>${icoCamera}Capture screen${kbd('Shift+C')}</button>
    <div id="cap-status" class="status ${cap.error ? 'error' : cap.warn ? 'warn' : ''}" title="${escapeAttr(cap.title)}">${escapeHtml(cap.msg)}</div>
    <div class="vprog" id="cap-progress" ${cap.inFlight ? '' : 'style="display:none;"'}><span style="width:${pct}%"></span></div>
    <div class="row"><span class="eyebrow">This session</span><span class="count">${screens.length}</span></div>
  </div>
  <div class="scroll">${screenList(screens, { reverse: true })}</div>
  <div class="foot">
    <button class="navbtn" data-act="stop">${icoStop}Stop &amp; review</button>
  </div>`
}

/* ---- Video Mix session (live) ---- */
// The mm:ss timer and the open clip's "…and counting" row tick locally (from
// videoSession.startedAt); markers re-render through storage.onChanged like
// every other view.
function viewVideoRecording(s) {
  const vs = s.videoSession || { startedAt: Date.now(), markers: [], tabTitle: '', tabId: null }
  const { items, openClipNo, openIn } = videoSequence(vs)
  const elapsed = Math.max(0, (Date.now() - vs.startedAt) / 1000)

  // Cache what the 1s ticker needs so it can update text without a re-render.
  ui.video = { startedAt: vs.startedAt, tabId: vs.tabId, mode: vs.mode, openIn }

  const openRow = `<div class="srow live">
    <span class="idx">${String(items.length + 1).padStart(2, '0')}</span>
    <span class="sthumb"><span class="recdot-sm"></span></span>
    <span class="grow"><span class="sname">Clip ${openClipNo}</span><span class="smeta" id="vopenseg-meta">${escapeHtml(fmtClock(openIn))} – now · ${escapeHtml(fmtClock(elapsed - openIn))}</span></span>
    <span class="newtag" style="color:var(--rec);">REC</span>
  </div>`
  const closedRows = items
    .slice()
    .reverse()
    .map((it, ri) => {
      const n = items.length - ri
      const idx = String(n).padStart(2, '0')
      if (it.type === 'clip') {
        return `<div class="srow">
          <span class="idx">${idx}</span>
          <span class="sthumb">${icoClip}</span>
          <span class="grow"><span class="sname">Clip ${it.n}</span><span class="smeta">${fmtClock(it.in)} – ${fmtClock(it.out)} · ${fmtClock(it.out - it.in)}</span></span>
          <span class="tick">${icoCheck}</span>
        </div>`
      }
      return `<div class="srow">
        <span class="idx">${idx}</span>
        <span class="sthumb cam">${icoCamera}</span>
        <span class="grow"><span class="sname">${escapeHtml(it.label || 'Screenshot')}</span><span class="smeta">Screenshot · at ${fmtClock(it.at)}</span></span>
        <span class="tick">${icoCheck}</span>
      </div>`
    })
    .join('')

  return `<div class="psec" style="padding-bottom:6px;">
    <div class="banner banner-rec">
      <span class="pulse"></span>
      <div class="grow">
        <div class="vtimer" id="vtimer">${fmtClock(elapsed)}</div>
        <div class="bs">Recording${vs.tabTitle ? ` · ${escapeHtml(vs.tabTitle)}` : ' this tab'}</div>
        <div class="bs vaway hide" id="vaway">You've left the recorded tab — it's still recording.</div>
      </div>
    </div>
    <button class="capbtn" data-act="video-clip">${icoClip}Capture clip</button>
    <button class="ghostbtn" data-act="video-shot">${icoCamera}Capture screenshot${kbd('Shift+C')}</button>
    <div class="hint">${icoInfo}Shift+C works on the page too — hover states stay put because the mouse never moves.</div>
    <div id="cap-status" class="status ${ui.error ? 'error' : ''}">${escapeHtml(ui.error)}</div>
    <div class="row"><span class="eyebrow">This session</span><span class="count">${items.length + 1}</span></div>
  </div>
  <div class="scroll">${openRow}${closedRows}</div>
  <div class="foot">
    <button class="navbtn" data-act="video-stop">${icoStop}Stop &amp; review</button>
  </div>`
}

// Flatten markers into the chronological sequence the demo will end up with:
// closed clips keyed by their end, screenshots keyed by when they were grabbed.
function videoSequence(vs) {
  const markers = vs.markers || []
  const boundaries = markers
    .filter((m) => m.kind === 'clip')
    .map((m) => m.at)
    .sort((a, b) => a - b)
  const clips = boundaries.map((b, i) => ({ type: 'clip', in: i ? boundaries[i - 1] : 0, out: b, key: b }))
  const shots = markers
    .filter((m) => m.kind === 'shot')
    .map((m) => ({ type: 'shot', at: m.at, label: m.label, key: m.at }))
  const items = [...clips, ...shots].sort((a, b) => a.key - b.key)
  let n = 0
  items.forEach((it) => { if (it.type === 'clip') { n += 1; it.n = n } })
  return { items, openClipNo: n + 1, openIn: boundaries.length ? boundaries[boundaries.length - 1] : 0 }
}

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec))
  const two = (v) => String(v).padStart(2, '0')
  const h = Math.floor(s / 3600)
  const m = Math.floor(s / 60) % 60
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`
}

/* ---- Video Mix ingest (saving after stop) ---- */
function viewVideoIngest(s) {
  const ing = s.videoIngest || {}
  if (ing.phase === 'error') {
    // A retriable failure keeps the recording alive in the offscreen document;
    // discarding is the explicit way out (it also frees the recorder).
    const canRetry = !!s.videoSession
    // A revoked session (e.g. signing out of the web app kills the extension's
    // tokens too) can only be fixed by reconnecting — lead with that button.
    const needsReconnect = /reconnect/i.test(ing.error || '')
    return `<div class="psec">
      <div class="banner" style="background:var(--coral-soft);border:1px solid rgba(225,29,72,0.3);">
        <span style="color:var(--rose);flex-shrink:0;display:grid;place-items:center;">${icoAlert}</span>
        <div class="grow"><div class="bt">Couldn't save the recording</div><div class="bs">${escapeHtml(ing.error || 'Something went wrong')}</div></div>
      </div>
      ${canRetry
        ? `${needsReconnect ? `<button class="capbtn" data-act="connect">${icoLogin}Reconnect DemoStacker</button>` : ''}
           <button class="${needsReconnect ? 'ghostbtn' : 'capbtn'}" data-act="video-retry">Try again</button>
           <div class="hint">${icoInfo}Your recording is kept until it uploads — retrying won't lose it.</div>
           <button class="linky" data-act="video-discard" style="align-self:center;">Discard this recording</button>`
        : `<button class="ghostbtn" data-act="video-dismiss">Back to capture</button>`}
      <div id="cap-status" class="status ${ui.error ? 'error' : ''}">${escapeHtml(ui.error)}</div>
    </div>`
  }
  const label =
    ing.phase === 'uploading'
      ? `Uploading video${typeof ing.pct === 'number' ? ` · ${Math.round(ing.pct * 100)}%` : '…'}`
      : ing.phase === 'steps'
        ? 'Creating your clips and steps…'
        : 'Saving your recording…'
  const pct = ing.phase === 'uploading' ? ing.pct || 0 : ing.phase === 'steps' ? 1 : 0.04
  return `<div class="psec">
    <div class="banner banner-rec" style="border-color:var(--primary-border);background:var(--primary-softer);">
      <span class="spin"></span>
      <div class="grow"><div class="bt">${label}</div><div class="bs">Hang tight — your demo opens in DemoStacker when it's ready.</div></div>
    </div>
    <div class="vprog"><span style="width:${Math.round(Math.min(1, Math.max(0, pct)) * 100)}%"></span></div>
  </div>`
}

function viewReview(s) {
  const screens = s.sessionScreens || []
  const vdone = s.activeDemoType === 'video' && s.videoIngest?.phase === 'done'
  const vclips = vdone ? s.videoIngest.clips || 0 : 0
  const vshots = vdone ? s.videoIngest.shots || 0 : 0
  const bannerTitle = vdone
    ? `Recording saved · ${vclips} ${vclips === 1 ? 'clip' : 'clips'}${vshots ? ` · ${vshots} ${vshots === 1 ? 'screenshot' : 'screenshots'}` : ''}`
    : `Session captured · ${screens.length} ${screens.length === 1 ? 'screen' : 'screens'}`
  return `<div class="psec" style="padding-bottom:6px;">
    <div class="banner banner-ok">
      <span class="okmark">${icoCheck}</span>
      <div class="grow"><div class="bt">${bannerTitle}</div><div class="bs">${vdone ? 'The full video and every step are in your demo' : 'Review and edit in DemoStacker'}</div></div>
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
// Which view is currently on screen — CAPTURE_STATUS broadcasts only concern
// the recording view (viewReady/viewReview single captures keep their own
// response-driven status), so the handler checks this before touching state.
let currentView = null

async function render() {
  const s = await getState()
  const connected = !!(s.accessToken && s.supabaseUrl)
  const ingesting = s.videoIngest && s.videoIngest.phase && s.videoIngest.phase !== 'done'
  let view
  if (!connected) view = 'connect'
  else if (s.recording && s.activeDemoType === 'video' && s.videoSession) view = 'videorec'
  else if (s.recording) view = 'recording'
  else if (ingesting) view = 'videoingest'
  else if (ui.screen === 'picker' || !s.activeDemoId) view = 'picker'
  else if (ui.screen === 'review') view = 'review'
  else view = 'ready'

  let body
  if (view === 'connect') body = viewConnect()
  else if (view === 'videorec') body = viewVideoRecording(s)
  else if (view === 'recording') body = viewRecording(s)
  else if (view === 'videoingest') body = viewVideoIngest(s)
  else if (view === 'picker') body = viewPicker(s)
  else if (view === 'review') body = viewReview(s)
  else body = viewReady(s)

  app.innerHTML = header(view, s) + body
  currentView = view
  ensureVideoTimer(view === 'videorec')
}

// One shared 1s ticker for the live video view. It only patches text (timer,
// open-clip duration, "left the tab" note) — full re-renders stay driven by
// storage.onChanged so typing/scroll state elsewhere is never clobbered.
let videoTick = 0
function ensureVideoTimer(on) {
  if (on && !videoTick) videoTick = setInterval(videoTimerTick, 1000)
  if (!on && videoTick) {
    clearInterval(videoTick)
    videoTick = 0
  }
}

async function videoTimerTick() {
  const t = document.getElementById('vtimer')
  if (!t || !ui.video) return
  const elapsed = Math.max(0, (Date.now() - ui.video.startedAt) / 1000)
  t.textContent = fmtClock(elapsed)
  const seg = document.getElementById('vopenseg-meta')
  if (seg) seg.textContent = `${fmtClock(ui.video.openIn)} – now · ${fmtClock(elapsed - ui.video.openIn)}`
  // In relay mode the user may have shared a window/screen, not this tab —
  // the "left the recorded tab" note only makes sense for silent tab capture.
  if (ui.video.mode !== 'tab') return
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    const away = !!(tab && ui.video.tabId && tab.id !== ui.video.tabId)
    const note = document.getElementById('vaway')
    if (note) note.classList.toggle('hide', !away)
  } catch {
    /* tab query unavailable — skip the away note */
  }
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
    /* restricted page (chrome://, Web Store, PDF) — captures can't run there */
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
    if (ui.pickerType === 'video') {
      // Video Mix records the tab as video, driven from the panel.
      await startVideoSession()
      return
    }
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
  const { activeDemoType } = await getState()
  if (activeDemoType === 'video') return startVideoSession()
  await applyResize()
  await chrome.storage.local.set({ recording: true, sessionScreens: [] })
  await injectContentScript()
}

/* ---------------- Video Mix session actions ---------------- */

// Ask background to start tab capture into the offscreen recorder. On success
// the storage change flips the panel into the videorec view.
//
// Silent tab capture needs Chrome to consider the extension "invoked" on the
// tab (a toolbar click), and that grant evaporates on navigation/tab switch —
// so when background reports INVOKE_REQUIRED we fall back to Chrome's own
// share picker (desktopCapture). Picker stream ids are frame-bound to the
// document that requested them, so in that fallback THIS panel consumes the
// stream and runs the MediaRecorder, relaying encoded chunks to the offscreen
// document — which stays the durable buffer/uploader either way.
async function startVideoSession() {
  setStatus('Starting the recording…', false)
  try {
    await applyResize()
    // The Shift+C hotkey lives in the content script — make sure the recorded
    // tab has it even if it was open before the extension loaded.
    await injectContentScript()
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id) throw new Error('No active tab to record')
    let resp = await sendStartVideo({ tabId: tab.id, tabTitle: tab.title || '' })
    if (!resp?.ok && resp?.code === 'INVOKE_REQUIRED') {
      setStatus('Pick this tab in the Chrome dialog to start…', false)
      const streamId = await chooseShareStream()
      if (!streamId) throw new Error('Recording cancelled — nothing was chosen to share.')
      resp = await startRelayRecording(streamId, tab)
    }
    if (!resp?.ok) throw new Error(resp?.error || 'Could not start the recording')
    ui.error = ''
  } catch (e) {
    ui.error = e.message
    setStatus(e.message, true)
    render()
  }
}

function sendStartVideo(fields) {
  return new Promise((resolve) =>
    chrome.runtime.sendMessage({ type: 'START_VIDEO_RECORDING', ...fields }, (r) =>
      resolve(chrome.runtime.lastError ? { ok: false, error: chrome.runtime.lastError.message } : r),
    ),
  )
}

// Chrome's native share picker. Resolves null if the user cancels.
function chooseShareStream() {
  return new Promise((resolve) => {
    try {
      chrome.desktopCapture.chooseDesktopMedia(['tab', 'window', 'screen'], (streamId) => {
        resolve(streamId || null)
      })
    } catch {
      resolve(null)
    }
  })
}

/* ---- relay recorder (picker fallback) ---- */
// The panel owns the stream + MediaRecorder; every encoded chunk is pushed to
// the offscreen document as it appears, so at most ~1s is lost if this panel
// closes. A bare "lifeline" Port lets background notice that close and
// finalise the session with what was already relayed.
let relay = null // { stream, recorder, video, lifeline, sendQueue, stopped }

async function startRelayRecording(streamId, tab) {
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: streamId,
          maxWidth: 2560,
          maxHeight: 1440,
          maxFrameRate: 30,
        },
      },
    })
  } catch (e) {
    return { ok: false, error: `Could not open the shared stream (${e.message})` }
  }

  const mimeType = pickWebm()
  const resp = await sendStartVideo({ tabId: tab.id, tabTitle: tab.title || '', relay: true, mimeType })
  if (!resp?.ok) {
    stream.getTracks().forEach((t) => t.stop())
    return resp
  }

  const video = document.createElement('video')
  video.muted = true
  video.srcObject = stream
  await video.play().catch(() => {})

  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 })
  relay = { stream, recorder, video, lifeline: chrome.runtime.connect({ name: 'video-relay-lifeline' }), sendQueue: Promise.resolve(), stopped: null }
  relay.stopped = new Promise((resolve) => { recorder.onstop = () => resolve() })
  recorder.ondataavailable = (e) => {
    if (!e.data || !e.data.size) return
    // Serialise on each ack so chunks reach the offscreen buffer in order.
    relay.sendQueue = relay.sendQueue.then(async () => {
      const b64 = await blobToB64(e.data)
      await new Promise((resolve) =>
        chrome.runtime.sendMessage({ target: 'offscreen', type: 'RELAY_CHUNK', b64 }, () => {
          void chrome.runtime.lastError
          resolve()
        }),
      )
    })
  }
  recorder.start(1000)
  const [track] = stream.getVideoTracks()
  if (track) {
    // Chrome's floating "Stop sharing" bar ends the track — treat it as Stop.
    track.onended = async () => {
      await flushRelay()
      chrome.runtime.sendMessage({ type: 'STOP_VIDEO_RECORDING' }, () => void chrome.runtime.lastError)
    }
  }
  return { ok: true }
}

// Stop the recorder and wait until every chunk (including the final flush) has
// been acked by the offscreen document.
async function flushRelay() {
  if (!relay) return
  const r = relay
  if (r.recorder.state !== 'inactive') r.recorder.stop()
  await r.stopped
  await r.sendQueue
  chrome.runtime.sendMessage({ target: 'offscreen', type: 'RELAY_END' }, () => void chrome.runtime.lastError)
  r.stream.getTracks().forEach((t) => t.stop())
  r.video.srcObject = null
  try { r.lifeline.disconnect() } catch { /* already gone */ }
  relay = null
}

function grabRelayFrame() {
  const v = relay?.video
  if (!v || !v.videoWidth) return null
  const canvas = document.createElement('canvas')
  canvas.width = v.videoWidth
  canvas.height = v.videoHeight
  canvas.getContext('2d').drawImage(v, 0, 0)
  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height }
}

function pickWebm() {
  const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || 'video/webm'
}

function blobToB64(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result).split(',')[1] || '')
    fr.onerror = () => reject(new Error('Could not encode a video chunk'))
    fr.readAsDataURL(blob)
  })
}

// Messages addressed to the panel:
//  - RELAY_STOP: background asks us to stop the relay recorder before it
//    assembles the blob.
//  - GRAB_RELAY_FRAME: a Shift+C snapshot arrived frameless (from a content
//    script) during a relay session — the live <video> is here, so background
//    asks us for the frame.
//  - CAPTURE_STATUS: live progress from a content-script capture (standard/
//    sandbox sessions), whether triggered by our button or the page hotkey.
chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg?.target !== 'panel') return undefined
  if (msg.type === 'RELAY_STOP') {
    flushRelay()
      .then(() => respond({ ok: true }))
      .catch(() => respond({ ok: true })) // never hold up the stop over cleanup
    return true
  }
  if (msg.type === 'GRAB_RELAY_FRAME') {
    const frame = grabRelayFrame()
    respond(frame ? { ok: true, ...frame } : { ok: false, error: 'No live relay stream' })
    return undefined // responded synchronously
  }
  if (msg.type === 'CAPTURE_STATUS') {
    // Only the recording view renders from ui.capture; single-screen captures
    // in ready/review keep their own response-driven status line.
    if (currentView === 'recording') applyCaptureStatus(msg)
    return undefined
  }
  return undefined
})

function videoMarkClip() {
  const btn = document.querySelector('[data-act="video-clip"]')
  if (btn) btn.disabled = true
  chrome.runtime.sendMessage({ type: 'VIDEO_MARK_CLIP' }, (resp) => {
    if (btn) btn.disabled = false
    if (chrome.runtime.lastError || !resp?.ok) setStatus(resp?.error || 'Could not mark the clip', true)
    // Success re-renders via storage.onChanged (a new marker landed).
  })
}

async function videoSnapshot() {
  const btn = document.querySelector('[data-act="video-shot"]')
  if (btn) btn.disabled = true
  setStatus('Capturing…', false)
  // Relay mode: the live <video> is right here — grab the frame locally.
  // The label stays empty so background resolves the recorded tab's *current*
  // title (the session-start title goes stale as the user navigates).
  const frame = relay ? grabRelayFrame() : undefined
  chrome.runtime.sendMessage({ type: 'VIDEO_SNAPSHOT', label: '', frame }, (resp) => {
    if (btn) btn.disabled = false
    if (chrome.runtime.lastError || !resp?.ok) setStatus(resp?.error || 'Screenshot failed', true)
    else setStatus('Captured ✓', false)
  })
}

function videoStop() {
  const btn = document.querySelector('[data-act="video-stop"]')
  if (btn) {
    btn.disabled = true
    btn.textContent = 'Finishing…'
  }
  chrome.runtime.sendMessage({ type: 'STOP_VIDEO_RECORDING' }, (resp) => {
    if (chrome.runtime.lastError || !resp?.ok) {
      if (btn) {
        btn.disabled = false
        btn.innerHTML = `${icoStop}Stop &amp; review`
      }
      setStatus(resp?.error || 'Could not stop the recording', true)
    }
    // Success: recording flips false + videoIngest appears → ingest view.
  })
}

function videoRetry() {
  chrome.runtime.sendMessage({ type: 'RETRY_VIDEO_INGEST' }, (resp) => {
    if (chrome.runtime.lastError || !resp?.ok) setStatus(resp?.error || 'Retry failed', true)
  })
}

function videoDiscard() {
  chrome.runtime.sendMessage({ type: 'DISCARD_VIDEO_RECORDING' }, () => {
    ui.screen = null
    ui.error = ''
    render()
  })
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

/* ---- session capture (recording view) ---- */
// The primary capture path during a standard/sandbox session. The content
// script owns the actual capture + upload; live progress arrives back as
// CAPTURE_STATUS broadcasts, and the direct response is the backstop that
// settles the button if a broadcast was missed (e.g. the panel re-opened
// mid-capture).
async function sessionCapture() {
  if (ui.capture.inFlight) return
  applyCaptureStatus({ phase: 'capturing', pct: 0 })
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id) throw new Error('No active tab')
    await injectContentScript()
    chrome.tabs.sendMessage(tab.id, { type: 'CAPTURE_SCREEN', label: '' }, (result) => {
      if (chrome.runtime.lastError) {
        applyCaptureStatus({ phase: 'error', error: "This page can't be captured — try reloading it." })
        return
      }
      if (result?.ok) applyCaptureStatus({ phase: 'done', warnings: result.warnings || [], stats: result.stats || null })
      else applyCaptureStatus({ phase: 'error', error: result?.error || 'Capture failed' })
    })
  } catch (e) {
    applyCaptureStatus({ phase: 'error', error: e.message })
  }
}

// Fold a CAPTURE_STATUS-shaped update into ui.capture and repaint. Terminal
// phases re-render (cheap, and the sessionScreens change re-renders anyway);
// progress ticks patch the DOM directly like the video timer does, so a busy
// capture doesn't churn full renders. Idempotent — the broadcast and the
// direct sendMessage response can both report the same terminal state.
function applyCaptureStatus(m) {
  if (m.phase === 'capturing' || m.phase === 'uploading') {
    const wasInFlight = ui.capture.inFlight
    ui.capture = { inFlight: true, pct: m.pct || 0, msg: m.phase === 'capturing' ? 'Capturing…' : 'Uploading…', warn: false, error: false, title: '' }
    if (wasInFlight) patchCaptureDom()
    else render() // button just disabled / progress bar just appeared
    return
  }
  if (m.phase === 'done') {
    const warnings = m.warnings || []
    if (warnings.length) {
      // Captured, but it may not look right (canvas charts, cross-origin
      // frames, blocked styling): amber note with the first warning; the full
      // list goes to the tooltip and console.
      const first = warnings[0]
      ui.capture = {
        inFlight: false,
        pct: 1,
        msg: 'Captured ✓ · ⚠ ' + (first.length > 80 ? first.slice(0, 79) + '…' : first),
        warn: true,
        error: false,
        title: warnings.join('\n\n'),
      }
      console.warn('[DemoStacker] Capture notes:\n- ' + warnings.join('\n- '))
    } else {
      const st = m.stats
      ui.capture = {
        inFlight: false,
        pct: 1,
        msg: st ? `Captured ✓ (${st.inlined} assets${st.skippedLarge ? `, ${st.skippedLarge} skipped` : ''})` : 'Captured ✓',
        warn: false,
        error: false,
        title: '',
      }
    }
    render()
    return
  }
  if (m.phase === 'error') {
    ui.capture = { inFlight: false, pct: 0, msg: m.error || 'Capture failed', warn: false, error: true, title: '' }
    render()
  }
}

function patchCaptureDom() {
  const cap = ui.capture
  const el = document.getElementById('cap-status')
  if (el) {
    el.textContent = cap.msg
    el.title = cap.title
    el.className = `status ${cap.error ? 'error' : cap.warn ? 'warn' : ''}`
  }
  const prog = document.getElementById('cap-progress')
  if (prog) {
    prog.style.display = cap.inFlight ? '' : 'none'
    const fill = prog.querySelector('span')
    if (fill) fill.style.width = `${Math.round(Math.min(1, Math.max(0, cap.pct)) * 100)}%`
  }
  const btn = document.querySelector('[data-act="session-shot"]')
  if (btn) btn.disabled = cap.inFlight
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
    case 'session-shot': return sessionCapture()
    case 'capture-single': return captureSingle()
    case 'video-clip': return videoMarkClip()
    case 'video-shot': return videoSnapshot()
    case 'video-stop': return videoStop()
    case 'video-retry': return videoRetry()
    case 'video-discard': return videoDiscard()
    case 'video-dismiss': chrome.storage.local.set({ videoIngest: null }); ui.error = ''; return undefined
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

// Shift+C works when the panel itself has focus too (the page listener only
// hears keys while the page is focused). Same guards as the content script;
// video sessions reuse the button handler, which grabs the relay frame locally
// when this panel owns the stream.
window.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyC' || !e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return
  if (e.repeat || e.isComposing) return
  const t = e.target
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
  getState().then((s) => {
    if (!s.recording) return
    if (s.activeDemoType === 'video' && s.videoSession) videoSnapshot()
    else sessionCapture()
  })
})

// Re-render on any shared-state change (token stored by the handshake, a screen
// captured via Shift+C on the page, the recording flag flipping). Transition to
// the review view when a recording ends.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return
  if (changes.recording) {
    const { oldValue, newValue } = changes.recording
    if (oldValue && !newValue) ui.screen = 'review'
    else if (!oldValue && newValue) ui.screen = null
    ui.capture = idleCapture() // stale per-capture status must not leak across sessions
  }
  render()
})

render()
