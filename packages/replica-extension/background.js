// Background service worker. Three responsibilities:
//   1. CORS bridge — fetch cross-origin CSS/fonts on behalf of the content script.
//   2. API upload — push captured screens to DemoStacker (a Supabase Edge Function).
//   3. Auth handshake — receive the session token from the DemoStacker web app.
//
// DemoStacker is a static-export app, so the server-side "API" is a Supabase Edge
// Function. The web client and this extension both write via the user's JWT, so
// row-level security enforces ownership — no service key ever reaches the browser.

// The extension surfaces its UI as a Chrome side panel (docked right) rather than
// a popup. Making the toolbar icon open the panel needs this one call — there is no
// default_popup in the manifest, so without it the icon click would do nothing.
if (chrome.sidePanel?.setPanelBehavior) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {})
}
if (chrome.action?.setBadgeBackgroundColor) {
  chrome.action.setBadgeBackgroundColor({ color: '#FA7A05' }).catch(() => {})
}

// connection = { supabaseUrl, anonKey, accessToken, refreshToken, expiresAt,
//                activeDemoId, activeDemoType, appUrl, user }
async function getConnection() {
  return new Promise((resolve) => {
    chrome.storage.local.get(
      ['supabaseUrl', 'anonKey', 'accessToken', 'refreshToken', 'expiresAt',
       'activeDemoId', 'activeDemoType', 'appUrl', 'user'],
      (data) => resolve(data),
    )
  })
}

// Refresh the stored Supabase session with the rotating refresh token. Supabase
// access tokens expire in ~1h; the extension used to store one at handshake and
// never refresh it, so every create/upload 401'd once it lapsed. Refresh tokens
// are single-use and rotate on each call, so concurrent 401s MUST share one
// refresh (a single-flight promise) or all but the first get "Invalid Refresh
// Token" and brick the session. Returns the fresh access token.
let refreshInFlight = null
function refreshAccessToken() {
  if (refreshInFlight) return refreshInFlight
  refreshInFlight = (async () => {
    const c = await getConnection()
    if (!c.refreshToken || !c.supabaseUrl) throw new Error('SESSION_EXPIRED')
    const base = c.supabaseUrl.replace(/\/$/, '')
    let r
    try {
      r = await fetch(`${base}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: c.anonKey || '' },
        body: JSON.stringify({ refresh_token: c.refreshToken }),
      })
    } catch {
      throw new Error('AUTH_UNREACHABLE') // network blip — the current token may still be fine
    }
    // 4xx is a definitive rejection — e.g. "Refresh Token Not Found" after the
    // user signed out of the web app, which revokes every session including the
    // one handed to this extension. 5xx is the auth service having a moment.
    if (!r.ok) throw new Error(r.status >= 500 ? 'AUTH_UNREACHABLE' : 'SESSION_EXPIRED')
    const j = await r.json()
    if (!j.access_token) throw new Error('SESSION_EXPIRED')
    const expiresAt = j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600)
    await chrome.storage.local.set({
      accessToken: j.access_token,
      refreshToken: j.refresh_token || c.refreshToken,
      expiresAt,
    })
    return j.access_token
  })().finally(() => { refreshInFlight = null })
  return refreshInFlight
}

const RECONNECT_MSG = 'Session expired — reconnect to DemoStacker, then try again'

// expires_at is epoch SECONDS, so compare against Date.now()/1000.
function tokenExpired(conn) {
  return !!conn.expiresAt && conn.expiresAt - Date.now() / 1000 <= 0
}

// Whether a response means "your credentials were rejected". GoTrue/PostgREST
// use 401, but Supabase Storage reports a bad or expired JWT as 400 — status
// alone can't tell that apart from a genuinely bad request, so peek at the body.
async function isAuthRejection(res) {
  if (res.status === 401) return true
  if (res.status !== 400 && res.status !== 403) return false
  try {
    return /jwt|token/i.test(await res.clone().text())
  } catch {
    return false
  }
}

// fetch() against Supabase (REST + Storage) with the user's JWT, transparently
// refreshing on expiry. Injects Authorization + apikey so callers pass only their
// own headers (Content-Type, Prefer, x-upsert…). Refreshes proactively when the
// token is within 60s of expiry, and reactively once on an auth rejection.
async function authedFetch(url, opts = {}) {
  const conn = await getConnection()
  if (!conn.accessToken || !conn.supabaseUrl) throw new Error('Not connected to DemoStacker')
  let token = conn.accessToken
  if (conn.refreshToken && conn.expiresAt && conn.expiresAt - Date.now() / 1000 < 60) {
    try {
      token = await refreshAccessToken()
    } catch (e) {
      // A token that hasn't lapsed yet may still work; a lapsed one can't, and
      // sending it anyway just comes back as an opaque storage 400.
      if (e.message === 'SESSION_EXPIRED' && tokenExpired(conn)) throw new Error(RECONNECT_MSG)
    }
  }
  const run = (tok) =>
    fetch(url, {
      ...opts,
      headers: { ...(opts.headers || {}), Authorization: `Bearer ${tok}`, apikey: conn.anonKey || '' },
    })
  let res = await run(token)
  if (conn.refreshToken && (await isAuthRejection(res))) {
    let fresh
    try { fresh = await refreshAccessToken() } catch { throw new Error(RECONNECT_MSG) }
    res = await run(fresh)
  }
  return res
}

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  // Create a new demo (name + type) from the panel and make it the active target.
  if (msg.type === 'CREATE_DEMO') {
    createDemoRow(msg.name, msg.demoType)
      .then((demo) => respond({ ok: true, demo }))
      .catch((e) => respond({ ok: false, error: e.message }))
    return true
  }

  // List the user's demos so the panel's "Add to existing" picker can offer them.
  // RLS scopes the query to this account via the JWT.
  if (msg.type === 'LIST_DEMOS') {
    listUserDemos()
      .then((demos) => respond({ ok: true, demos }))
      .catch((e) => respond({ ok: false, error: e.message }))
    return true
  }

  // Asset bridge — fetch a cross-origin stylesheet/font/image on behalf of the
  // content script's Sandbox serialiser. The extension's host_permissions make
  // background fetches exempt from CORS, so assets a page-context fetch couldn't
  // read (no Access-Control-Allow-Origin) still inline. Returns the serialiser's
  // fetchAsset shape: { ok, contentType, base64, text }.
  if (msg.type === 'FETCH_ASSET') {
    fetchAssetForSerializer(msg.url)
      .then((res) => respond(res))
      .catch(() => respond({ ok: false }))
    return true
  }

  // Screenshot bridge — the tabs API isn't reachable from a content script, so
  // it asks us to grab the visible viewport. The content script scrolls + stitches
  // the bands into a full-page image. activeTab + the <all_urls> host permission
  // already authorise this, so no extra manifest permission is needed.
  if (msg.type === 'CAPTURE_SCREENSHOT') {
    const windowId = sender.tab?.windowId
    const done = (dataUrl) => {
      if (chrome.runtime.lastError || !dataUrl) {
        respond({ ok: false, error: chrome.runtime.lastError?.message || 'Capture failed' })
      } else {
        respond({ ok: true, dataUrl })
      }
    }
    if (windowId != null) chrome.tabs.captureVisibleTab(windowId, { format: 'png' }, done)
    else chrome.tabs.captureVisibleTab({ format: 'png' }, done)
    return true
  }

  // Resize the current browser window to a preset capture size, so the page
  // reflows to (e.g.) a desktop layout before capture instead of the cramped
  // window that triggers a site's mobile breakpoint. chrome.windows needs no
  // extra permission. The outer window is sized to the requested viewport plus
  // the browser chrome height so the *content* lands close to the target.
  if (msg.type === 'RESIZE_WINDOW') {
    const { width, height } = msg
    // Reserve room for the toolbar/tab strip so the viewport ≈ requested height,
    // and anchor at the top-left so the full requested width fits on screen
    // (a window offset to the right gets clamped to the remaining space).
    const CHROME_PX = 88
    const bounds = {
      left: 0,
      top: 0,
      width: Math.round(width),
      height: Math.round(height) + CHROME_PX,
    }
    // Target the window the user is actually looking at. From a service worker
    // there's no "current" window, so use the last focused one.
    chrome.windows.getLastFocused((win) => {
      if (chrome.runtime.lastError || !win) {
        respond({ ok: false, error: chrome.runtime.lastError?.message || 'No window' })
        return
      }
      // Un-maximize FIRST in its own call: Chrome ignores width/height supplied
      // alongside a state change, and a maximized/fullscreen window can't be
      // resized at all — so the old single-call form silently no-op'd on the
      // common case of a maximized window. Apply the bounds in a second call.
      chrome.windows.update(win.id, { state: 'normal' }, () => {
        chrome.windows.update(win.id, bounds, () => {
          if (chrome.runtime.lastError) respond({ ok: false, error: chrome.runtime.lastError.message })
          else respond({ ok: true })
        })
      })
    })
    return true
  }

  return undefined
})

// Receive a captured screenshot streamed over a Port. A full-page PNG data URL
// can exceed the 64 MiB single-message cap, so the content script slices it into
// sub-cap chunks. We reassemble them here, then upload the image to Storage and
// insert a `demo_steps` row.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'upload-step') return
  let meta = null
  let total = 0
  let received = 0
  const chunks = []

  port.onMessage.addListener(async (msg) => {
    if (msg.kind === 'meta') {
      meta = msg.step
      total = msg.total || 0
      return
    }
    if (msg.kind === 'chunk') {
      chunks[msg.index] = msg.data
      received++
      return
    }
    if (msg.kind === 'end') {
      try {
        if (!meta) throw new Error('No capture metadata')
        if (received !== total) throw new Error('Incomplete upload — please retry')
        const data = chunks.join('')
        const result =
          meta.kind === 'sandbox' ? await storeSandboxScreen(meta, data) : await storeStep(meta, data)
        safePost(port, { kind: 'result', ok: true, result })
      } catch (e) {
        safePost(port, { kind: 'result', ok: false, error: e.message })
      }
    }
  })
})

function safePost(port, msg) {
  try { port.postMessage(msg) } catch { /* receiver already gone */ }
}

// Store one captured screenshot as a demo step: upload the PNG to the public
// `media` bucket (same path scheme as the web app's uploadScreenshot), then
// insert a `demo_steps` row via PostgREST. RLS scopes both writes to the user.
async function storeStep(meta, dataUrl) {
  const conn = await getConnection()
  if (!conn.accessToken || !conn.supabaseUrl) throw new Error('Not connected to DemoStacker')
  if (!conn.activeDemoId) throw new Error('No active demo selected')
  // The media bucket's RLS requires the first path segment to be the user's id.
  const userId = conn.user?.id || userIdFromToken(conn.accessToken)
  if (!userId) throw new Error('Could not resolve account — reconnect to DemoStacker')

  const base = conn.supabaseUrl.replace(/\/$/, '')
  const blob = await (await fetch(dataUrl)).blob()
  const path = `${userId}/demos/${conn.activeDemoId}/${meta.id}.png`

  // 1. Upload the PNG to Storage. Bounded so a stalled/oversized request always
  //    settles rather than hanging the panel's capture status.
  const ctrl = new AbortController()
  const timeout = setTimeout(() => ctrl.abort(), 120000)
  try {
    const up = await authedFetch(`${base}/storage/v1/object/media/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/png', 'x-upsert': 'true' },
      body: blob,
      signal: ctrl.signal,
    })
    if (up.status === 413) throw new Error('Screenshot too large to upload')
    if (!up.ok) throw new Error(`Storage error: ${up.status}`)
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Upload timed out')
    throw e
  } finally {
    clearTimeout(timeout)
  }
  const imageUrl = `${base}/storage/v1/object/public/media/${path}`

  // 2. Insert the step row at the next position via PostgREST.
  const position = await nextStepPosition(base, conn)
  const insert = await authedFetch(`${base}/rest/v1/demo_steps`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({
      id: meta.id,
      demo_id: conn.activeDemoId,
      position,
      image_url: imageUrl,
      image_width: meta.width ?? null,
      image_height: meta.height ?? null,
      title: meta.label || null,
      hotspots: [],
      media_kind: 'still',
    }),
  })
  if (!insert.ok) throw new Error(`API error: ${insert.status}`)

  // 3. Touch the demo so its updated_at / gallery cover refresh.
  await authedFetch(`${base}/rest/v1/demos?id=eq.${conn.activeDemoId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ updated_at: new Date().toISOString() }),
  }).catch(() => {})

  // 4. Track this session's screens locally for the panel.
  const { sessionScreens = [] } = await chrome.storage.local.get('sessionScreens')
  sessionScreens.push({ id: meta.id, label: meta.label, capturedAt: meta.capturedAt })
  await chrome.storage.local.set({ sessionScreens })
  return { id: meta.id, position }
}

// Highest existing step position + 1 (0 for the first), so extension captures
// append after any steps already on the demo.
async function nextStepPosition(base, conn) {
  try {
    const r = await authedFetch(
      `${base}/rest/v1/demo_steps?demo_id=eq.${conn.activeDemoId}&select=position&order=position.desc&limit=1`,
    )
    if (!r.ok) return 0
    const rows = await r.json()
    const max = Array.isArray(rows) && rows[0] ? Number(rows[0].position) : -1
    return Number.isFinite(max) ? max + 1 : 0
  } catch {
    return 0
  }
}

// Store one captured Sandbox screen: upload the self-contained HTML to the public
// `media` bucket (under a `screens/` subfolder so it can't collide with screenshot
// step ids), then insert a `sandbox_screens` row via PostgREST. RLS scopes both
// writes to the user, exactly like storeStep.
async function storeSandboxScreen(meta, html) {
  const conn = await getConnection()
  if (!conn.accessToken || !conn.supabaseUrl) throw new Error('Not connected to DemoStacker')
  if (!conn.activeDemoId) throw new Error('No active demo selected')
  const userId = conn.user?.id || userIdFromToken(conn.accessToken)
  if (!userId) throw new Error('Could not resolve account — reconnect to DemoStacker')

  const base = conn.supabaseUrl.replace(/\/$/, '')
  const blob = new Blob([html], { type: 'text/html' })
  const path = `${userId}/demos/${conn.activeDemoId}/screens/${meta.id}.html`

  // 1. Upload the HTML to Storage (bounded so a stalled request always settles).
  const ctrl = new AbortController()
  const timeout = setTimeout(() => ctrl.abort(), 120000)
  try {
    const up = await authedFetch(`${base}/storage/v1/object/media/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/html', 'x-upsert': 'true' },
      body: blob,
      signal: ctrl.signal,
    })
    if (up.status === 413) throw new Error('Captured page too large to upload')
    if (!up.ok) throw new Error(`Storage error: ${up.status}`)
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Upload timed out')
    throw e
  } finally {
    clearTimeout(timeout)
  }
  const htmlUrl = `${base}/storage/v1/object/public/media/${path}`

  // 2. Insert the sandbox_screens row at the next position.
  const position = await nextSandboxPosition(base, conn)
  const insert = await authedFetch(`${base}/rest/v1/sandbox_screens`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({
      id: meta.id,
      demo_id: conn.activeDemoId,
      position,
      html_url: htmlUrl,
      label: meta.label || 'Screen',
      base_url: meta.baseUrl || null,
    }),
  })
  if (!insert.ok) throw new Error(`API error: ${insert.status}`)

  // 3. Touch the demo so its updated_at refreshes.
  await authedFetch(`${base}/rest/v1/demos?id=eq.${conn.activeDemoId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ updated_at: new Date().toISOString() }),
  }).catch(() => {})

  // 4. Track this session's screens locally for the panel.
  const { sessionScreens = [] } = await chrome.storage.local.get('sessionScreens')
  sessionScreens.push({ id: meta.id, label: meta.label, capturedAt: meta.capturedAt })
  await chrome.storage.local.set({ sessionScreens })
  return { id: meta.id, position }
}

// Highest existing sandbox screen position + 1, so captures append in order.
async function nextSandboxPosition(base, conn) {
  try {
    const r = await authedFetch(
      `${base}/rest/v1/sandbox_screens?demo_id=eq.${conn.activeDemoId}&select=position&order=position.desc&limit=1`,
    )
    if (!r.ok) return 0
    const rows = await r.json()
    const max = Array.isArray(rows) && rows[0] ? Number(rows[0].position) : -1
    return Number.isFinite(max) ? max + 1 : 0
  } catch {
    return 0
  }
}

// Fetch an asset for the Sandbox serialiser, returning both a base64 (binary) and
// text view so it can inline images/fonts as data URIs and process CSS. Background
// fetches with host_permissions bypass CORS, so cross-origin assets that a page
// context couldn't read still inline.
async function fetchAssetForSerializer(url) {
  try {
    const r = await fetch(url)
    if (!r.ok) return { ok: false }
    const contentType = (r.headers.get('content-type') || '').split(';')[0]
    const buf = await r.arrayBuffer()
    return { ok: true, contentType, base64: bufferToBase64(buf), text: utf8Decode(buf) }
  } catch {
    return { ok: false }
  }
}

function bufferToBase64(buf) {
  const bytes = new Uint8Array(buf)
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

function utf8Decode(buf) {
  try {
    return new TextDecoder('utf-8').decode(buf)
  } catch {
    return ''
  }
}

// Create a new demo (name + type) straight from the extension and make it the
// active capture target. Returns { id, title }.
async function createDemoRow(name, type) {
  const conn = await getConnection()
  if (!conn.accessToken || !conn.supabaseUrl) throw new Error('Not connected to DemoStacker')
  const userId = conn.user?.id || userIdFromToken(conn.accessToken)
  if (!userId) throw new Error('Could not resolve account — reconnect to DemoStacker')
  const base = conn.supabaseUrl.replace(/\/$/, '')
  // The extension creates Standard, Video Mix, or Sandbox demos. Clone Mode
  // ('replica') is retired as a creatable type — existing replica demos still
  // capture (screenshots into demo_steps), they just can't be created here.
  // Unknown values fall back to 'standard' (the demos table default).
  const demoType = ['standard', 'video', 'sandbox'].includes(type) ? type : 'standard'
  const title = (name || '').trim() || 'Untitled demo'

  const r = await authedFetch(`${base}/rest/v1/demos`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({ user_id: userId, title, demo_type: demoType }),
  })
  if (!r.ok) throw new Error(`Could not create demo (${r.status})`)
  const rows = await r.json()
  const demo = Array.isArray(rows) ? rows[0] : rows
  if (!demo?.id) throw new Error('Create returned no demo')
  await chrome.storage.local.set({
    activeDemoId: demo.id,
    activeDemoType: demoType,
    sessionScreens: [],
    user: { ...(conn.user || {}), id: userId, demoTitle: demo.title },
  })
  return { id: demo.id, title: demo.title }
}

// Load the user's demos (newest first) for the panel's "Add to existing" picker.
// RLS scopes the rows to the signed-in account. Returns [{ id, title, demo_type }].
async function listUserDemos() {
  const conn = await getConnection()
  if (!conn.accessToken || !conn.supabaseUrl) throw new Error('Not connected to DemoStacker')
  const base = conn.supabaseUrl.replace(/\/$/, '')
  const r = await authedFetch(
    `${base}/rest/v1/demos?select=id,title,demo_type,updated_at&order=updated_at.desc`,
    { headers: { Accept: 'application/json' } },
  )
  if (!r.ok) throw new Error(`Could not load demos (${r.status})`)
  const rows = await r.json()
  return Array.isArray(rows) ? rows : []
}

// Decode the `sub` (user id) claim from a Supabase JWT without a library. Storage
// RLS authorizes writes by this same id, so it is the reliable source even when
// the stored user object predates id capture.
function userIdFromToken(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))).sub || null
  } catch {
    return null
  }
}

/* ======================= Video Mix session recording ======================= */
// Video Mix demos record the tab as real video instead of click-to-capture
// stills. The MediaRecorder lives in an offscreen document (offscreen/), which
// survives the side panel closing and this worker suspending; this worker owns
// all state (chrome.storage.local) and all database writes. The panel drives it
// with messages and re-renders off storage changes:
//
//   videoSession { demoId, tabId, tabTitle, startedAt, markers[], clipPlan? }
//     markers: { kind:'clip', at }             — lap boundary: one clip ends here
//              { kind:'shot', at, id, label }  — still already stored by storeStep
//   videoIngest null | { phase:'finishing'|'uploading'|'steps'|'done'|'error',
//                        pct?, error?, clips?, shots? }
//
// On stop the offscreen doc uploads the full .webm + one poster per clip, then
// posts VIDEO_INGEST_RESULT back here; finalizeVideoIngest() appends the video
// to demos.assets, inserts the clip steps, and re-positions this session's
// stills so everything lands in chronological order — exactly the shape the
// app's VideoMixEditor already edits. No web-app changes needed.

const MAX_RECORDING_MS = 30 * 60 * 1000
// Laps quicker than this are almost certainly a double-press; a clip this short
// is also below what the editor can meaningfully trim.
const MIN_CLIP_SECONDS = 0.5

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg?.target === 'offscreen') return undefined // background→offscreen broadcast echo
  if (msg?.target === 'panel') return undefined // content/background→panel broadcasts (CAPTURE_STATUS, GRAB_RELAY_FRAME)

  if (msg.type === 'START_VIDEO_RECORDING') {
    startVideoRecording(msg)
      .then(() => respond({ ok: true }))
      .catch((e) => respond({ ok: false, error: e.message, code: e.code }))
    return true
  }
  if (msg.type === 'VIDEO_MARK_CLIP') {
    appendVideoMarker((vs, at) => {
      const boundaries = vs.markers.filter((m) => m.kind === 'clip').map((m) => m.at)
      const last = boundaries.length ? Math.max(...boundaries) : 0
      if (at - last < MIN_CLIP_SECONDS) return null // double-press: ignore quietly
      return { kind: 'clip', at }
    })
      .then((marker) => respond({ ok: true, ignored: !marker, at: marker?.at }))
      .catch((e) => respond({ ok: false, error: e.message }))
    return true
  }
  if (msg.type === 'VIDEO_SNAPSHOT') {
    videoSnapshot(msg.label, msg.frame)
      .then(() => respond({ ok: true }))
      .catch((e) => respond({ ok: false, error: e.message }))
    return true
  }
  if (msg.type === 'STOP_VIDEO_RECORDING' || msg.type === 'RETRY_VIDEO_INGEST') {
    kickoffVideoIngest(msg.type === 'RETRY_VIDEO_INGEST')
      .then(() => respond({ ok: true }))
      .catch((e) => respond({ ok: false, error: e.message }))
    return true
  }
  if (msg.type === 'DISCARD_VIDEO_RECORDING') {
    ;(async () => {
      await chrome.offscreen.closeDocument().catch(() => {}) // drops the retained blob
      await chrome.storage.local.remove('videoSession')
      await chrome.storage.local.set({ recording: false, videoIngest: null })
      chrome.action.setBadgeText({ text: '' }).catch(() => {})
    })()
      .then(() => respond({ ok: true }))
      .catch((e) => respond({ ok: false, error: e.message }))
    return true
  }
  if (msg.type === 'VIDEO_SOURCE_ENDED') {
    // Recorded tab closed, capture killed, or max duration hit — treat as Stop.
    kickoffVideoIngest(false).catch(() => {})
    respond({ ok: true })
    return false
  }
  if (msg.type === 'VIDEO_INGEST_PROGRESS') {
    chrome.storage.local.get('videoIngest').then(({ videoIngest }) => {
      // Only move forward — a late 'uploading' tick must not revive a session
      // that already errored or finished.
      if (!videoIngest || ['finishing', 'uploading', 'steps'].includes(videoIngest.phase)) {
        chrome.storage.local.set({ videoIngest: { phase: msg.phase, pct: msg.pct } })
      }
    })
    respond({ ok: true })
    return false
  }
  if (msg.type === 'VIDEO_INGEST_RESULT') {
    const r = msg.result
    if (!r?.ok) {
      setIngestError(r?.error || 'Could not save the recording')
    } else {
      finalizeVideoIngest(r).catch((e) => setIngestError(e.message))
    }
    respond({ ok: true })
    return false
  }
  return undefined
})

// Two capture paths land here:
//  - silent tab capture ({tabId}): tabCapture.getMediaStreamId → the offscreen
//    doc consumes it (tab stream ids are extension-scoped). Needs the extension
//    to have been *invoked* on the tab, which everyday panel use often lacks —
//    any failure is flagged INVOKE_REQUIRED so the panel falls back to…
//  - relay ({relay:true, mimeType}): the panel showed Chrome's desktopCapture
//    picker and — because picker stream ids are frame-bound to the document
//    that requested them — records the stream ITSELF, relaying encoded chunks
//    to the offscreen doc, which stays the durable buffer + uploader.
async function startVideoRecording({ tabId, tabTitle, relay, mimeType }) {
  const conn = await getConnection()
  if (!conn.accessToken || !conn.supabaseUrl) throw new Error('Not connected to DemoStacker')
  if (!conn.activeDemoId) throw new Error('No active demo selected')
  if (!tabId) throw new Error('No active tab to record')
  const { videoSession } = await chrome.storage.local.get('videoSession')
  if (videoSession) throw new Error('A recording is already running')

  await ensureOffscreenDocument()
  if (relay) {
    const res = await sendToOffscreen({ type: 'RELAY_ARM', mimeType, maxMs: MAX_RECORDING_MS })
    if (!res?.ok) throw new Error(res?.error || 'Could not start the recorder')
  } else {
    let streamId
    try {
      streamId = await new Promise((resolve, reject) => {
        chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, (id) => {
          if (chrome.runtime.lastError || !id) reject(new Error(chrome.runtime.lastError?.message || 'blocked'))
          else resolve(id)
        })
      })
      const res = await sendToOffscreen({ type: 'OFFSCREEN_START', streamId, sourceType: 'tab', maxMs: MAX_RECORDING_MS })
      if (!res?.ok) throw new Error(res?.error || 'Could not start the recorder')
    } catch (e) {
      const err = new Error('Chrome needs you to pick the tab to record.')
      err.code = 'INVOKE_REQUIRED' // panel catches this and opens the share picker
      throw err
    }
  }

  await chrome.storage.local.set({
    recording: true,
    sessionScreens: [],
    videoSession: {
      demoId: conn.activeDemoId,
      mode: relay ? 'relay' : 'tab',
      tabId,
      tabTitle: tabTitle || '',
      startedAt: Date.now(),
      markers: [],
    },
    videoIngest: null,
  })
  chrome.action.setBadgeText({ text: 'REC' }).catch(() => {})
}

// The panel holds the recorder in relay mode; if it goes away mid-recording
// (toolbar toggle, window closed) this lifeline port disconnects and we
// finalise with everything relayed so far instead of recording into the void.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'video-relay-lifeline') return
  port.onDisconnect.addListener(async () => {
    const { videoSession, recording } = await chrome.storage.local.get(['videoSession', 'recording'])
    if (recording && videoSession?.mode === 'relay') kickoffVideoIngest(false).catch(() => {})
  })
})

// Serialise marker writes: two quick presses would otherwise read-modify-write
// videoSession concurrently and drop one marker. The build callback receives the
// live session + elapsed seconds and returns the marker to append (or null).
let markerWrite = Promise.resolve()
function appendVideoMarker(build) {
  markerWrite = markerWrite
    .catch(() => {}) // one failed append must not poison the chain
    .then(async () => {
      const { videoSession, recording } = await chrome.storage.local.get(['videoSession', 'recording'])
      if (!videoSession || !recording) throw new Error('No video recording in progress')
      const at = Math.max(0, (Date.now() - videoSession.startedAt) / 1000)
      const marker = build(videoSession, at)
      if (!marker) return null
      videoSession.markers = [...(videoSession.markers || []), marker]
      await chrome.storage.local.set({ videoSession })
      return marker
    })
  return markerWrite
}

// "Capture screenshot" during a video session: grab a frame of the *recorded*
// tab from the live stream (never scroll-and-stitch — that would be visible in
// the recording), store it through the normal still pipeline, then remember
// where in the timeline it belongs. In relay mode the live <video> lives in
// the panel: its own button grabs the frame and sends it along, but the
// Shift+C hotkey arrives frameless from a content script, so we fetch the
// frame from the panel ourselves. Single-flight because the hotkey can fire
// faster than a grab+upload completes — the marker chain below serialises
// markers, but nothing else stops a duplicate storeStep.
let snapshotBusy = false
async function videoSnapshot(label, frame) {
  if (snapshotBusy) throw new Error('A screenshot is already being captured')
  snapshotBusy = true
  try {
    const { videoSession, recording } = await chrome.storage.local.get(['videoSession', 'recording'])
    if (!videoSession || !recording) throw new Error('No video recording in progress')
    const at = Math.max(0, (Date.now() - videoSession.startedAt) / 1000)

    const grab = frame?.dataUrl
      ? { ok: true, dataUrl: frame.dataUrl, width: frame.width, height: frame.height }
      : videoSession.mode === 'relay'
        ? await requestPanelFrame()
        : await sendToOffscreen({ type: 'OFFSCREEN_GRAB_FRAME' })
    if (!grab?.ok) throw new Error(grab?.error || 'Could not grab a frame')

    // Label with the recorded tab's title *as of now* — the session-start
    // title (videoSession.tabTitle) goes stale as the user navigates, which
    // left every shot in a session sharing one name. Repeats get numbered.
    let base = (label || '').trim()
    if (!base) {
      const tab = videoSession.tabId ? await chrome.tabs.get(videoSession.tabId).catch(() => null) : null
      base = tab?.title || videoSession.tabTitle || 'Screenshot'
    }
    const shotLabels = (videoSession.markers || []).filter((m) => m.kind === 'shot').map((m) => m.label)
    const meta = {
      id: crypto.randomUUID(),
      label: dedupeLabel(base, shotLabels),
      width: grab.width,
      height: grab.height,
      capturedAt: new Date().toISOString(),
    }
    await storeStep(meta, grab.dataUrl)
    await appendVideoMarker(() => ({ kind: 'shot', at, id: meta.id, label: meta.label }))
  } finally {
    snapshotBusy = false
  }
}

// Browser-wide capture shortcut (default Alt+Shift+C, remappable at
// chrome://extensions/shortcuts). Mirrors the in-page Shift+C hotkey: it only
// does anything mid-session and routes by demo type. Standard/sandbox captures
// still run inside the page's content script, so tabs that can't host one
// (chrome://, Web Store) stay silent — same as the hotkey.
chrome.commands?.onCommand.addListener(async (command) => {
  if (command !== 'capture-screen') return
  const { recording, activeDemoType } = await chrome.storage.local.get(['recording', 'activeDemoType'])
  if (!recording) return
  if (activeDemoType === 'video') {
    videoSnapshot('').catch(() => {}) // busy/ended-session snapshots are non-fatal here
    return
  }
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id) return
    chrome.tabs.sendMessage(tab.id, { type: 'CAPTURE_SCREEN', label: '' }, () => void chrome.runtime.lastError)
  } catch {
    /* no capturable tab in focus */
  }
})

// Many apps keep one <title> across every route, so a session's screenshots
// would all share a name. Number the repeats: "Dashboard", "Dashboard · 2", …
// (Same helper as the content script's — the two contexts can't share modules.)
function dedupeLabel(base, existing) {
  const stem = base.replace(/ · \d+$/, '')
  const taken = existing.filter((l) => (l || '').replace(/ · \d+$/, '') === stem).length
  return taken ? `${stem} · ${taken + 1}` : base
}

// Ask the panel for a frame from its relay <video>. The panel is guaranteed
// open while relaying (the lifeline port finalises the session when it closes),
// but a close-race must resolve cleanly rather than hang the snapshot.
function requestPanelFrame() {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ ok: false, error: 'The recording panel is not responding' }), 3000)
    chrome.runtime.sendMessage({ target: 'panel', type: 'GRAB_RELAY_FRAME' }, (resp) => {
      clearTimeout(timer)
      if (chrome.runtime.lastError || !resp) resolve({ ok: false, error: chrome.runtime.lastError?.message || 'The recording panel is not responding' })
      else resolve(resp)
    })
  })
}

// Stop (or retry a failed stop): freeze the clip plan, hand the upload to the
// offscreen doc, and let VIDEO_INGEST_RESULT drive the database phase. The clip
// plan (step ids + in-points) is persisted so a retry reuses the same ids —
// uploads upsert and inserts ignore duplicates, making the whole path re-runnable.
let ingestKickoffInFlight = false
async function kickoffVideoIngest(isRetry) {
  // Stop click and tab-close can land within the same worker life a few ms
  // apart — before either has written the 'finishing' phase the other checks.
  if (ingestKickoffInFlight && !isRetry) return
  ingestKickoffInFlight = true
  try {
    await kickoffVideoIngestInner(isRetry)
  } finally {
    ingestKickoffInFlight = false
  }
}

async function kickoffVideoIngestInner(isRetry) {
  const { videoSession, videoIngest } = await chrome.storage.local.get(['videoSession', 'videoIngest'])
  if (!videoSession) throw new Error('No video recording in progress')
  const running = videoIngest && ['finishing', 'uploading', 'steps'].includes(videoIngest.phase)
  if (running && !isRetry) return // stop already underway (e.g. Stop click + tab close)

  await chrome.storage.local.set({ recording: false, videoIngest: { phase: 'finishing' } })
  chrome.action.setBadgeText({ text: '' }).catch(() => {})

  try {
    if (!videoSession.clipPlan) {
      const boundaries = videoSession.markers
        .filter((m) => m.kind === 'clip')
        .map((m) => m.at)
        .sort((a, b) => a - b)
      videoSession.clipPlan = [0, ...boundaries].map((inSec) => ({
        stepId: crypto.randomUUID(),
        in: inSec,
      }))
      await chrome.storage.local.set({ videoSession })
    }

    // In relay mode the panel holds the MediaRecorder: ask it to stop and flush
    // its final chunks before the offscreen doc assembles the blob. If the
    // panel is already gone (lifeline fired), proceed with what was relayed.
    if (videoSession.mode === 'relay') {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 5000)
        chrome.runtime.sendMessage({ target: 'panel', type: 'RELAY_STOP' }, () => {
          void chrome.runtime.lastError // no panel listening — fine
          clearTimeout(timer)
          resolve()
        })
      })
    }

    const auth = await getFreshAuth(videoSession.demoId)
    const res = await sendToOffscreen({ type: 'OFFSCREEN_STOP', auth, clipPlan: videoSession.clipPlan })
    if (!res?.ok) throw new Error(res?.error || 'The recorder is no longer available')
  } catch (e) {
    await setIngestError(e.message)
    throw e
  }
}

// Database phase, run when the offscreen doc reports the upload finished:
// register the video as the demo's source asset, insert one clip step per lap
// segment, and re-position this session's screenshots chronologically.
let finalizeInFlight = false
async function finalizeVideoIngest(result) {
  if (finalizeInFlight) return // duplicate VIDEO_INGEST_RESULT (double-stop race)
  finalizeInFlight = true
  try {
    await finalizeVideoIngestInner(result)
  } finally {
    finalizeInFlight = false
  }
}

async function finalizeVideoIngestInner(result) {
  const { videoSession } = await chrome.storage.local.get('videoSession')
  if (!videoSession) return // already finalized
  await chrome.storage.local.set({ videoIngest: { phase: 'steps' } })

  const conn = await getConnection()
  const base = conn.supabaseUrl.replace(/\/$/, '')
  const demoId = videoSession.demoId
  const duration = result.duration

  // 1. Append the recording to demos.assets (skip if a retry already did).
  const dr = await authedFetch(`${base}/rest/v1/demos?id=eq.${demoId}&select=assets`)
  if (!dr.ok) throw new Error(`Could not load the demo (${dr.status})`)
  const drows = await dr.json()
  const assets = Array.isArray(drows?.[0]?.assets) ? drows[0].assets : []
  if (!assets.some((a) => a?.id === result.assetId)) {
    assets.push({
      id: result.assetId,
      url: result.url,
      name: `Session recording — ${new Date().toLocaleDateString()}`,
      duration,
      width: result.width || undefined,
      height: result.height || undefined,
    })
  }
  const patch = await authedFetch(`${base}/rest/v1/demos?id=eq.${demoId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ assets, updated_at: new Date().toISOString() }),
  })
  if (!patch.ok) throw new Error(`Could not save the recording to the demo (${patch.status})`)

  // 2. Lap segments → clip steps. Marker times are wall-clock; the encoded video
  //    can come out marginally shorter, so clamp and drop empty tails.
  const plan = videoSession.clipPlan || []
  const segments = plan
    .map((p, i) => ({
      stepId: p.stepId,
      in: Math.min(p.in, duration),
      out: Math.min(i + 1 < plan.length ? plan[i + 1].in : duration, duration),
    }))
    .filter((s) => s.out - s.in >= MIN_CLIP_SECONDS / 2)

  // 3. Chronological order across clips + screenshots: a clip "completes" at its
  //    out-point, a screenshot at the moment it was grabbed.
  const shots = videoSession.markers.filter((m) => m.kind === 'shot')
  const ordered = [
    ...segments.map((s) => ({ type: 'clip', key: s.out, seg: s })),
    ...shots.map((m) => ({ type: 'shot', key: m.at, marker: m })),
  ].sort((a, b) => a.key - b.key)

  // New steps append after whatever the demo already had (same rule as storeStep).
  const pr = await authedFetch(
    `${base}/rest/v1/demo_steps?demo_id=eq.${demoId}&select=id,position&order=position.desc`,
  )
  const prows = pr.ok ? await pr.json() : []
  const shotIds = new Set(shots.map((m) => m.id))
  const maxExisting = (Array.isArray(prows) ? prows : [])
    .filter((r) => !shotIds.has(r.id))
    .reduce((mx, r) => Math.max(mx, Number(r.position) || 0), -1)
  const basePos = maxExisting + 1

  let clipNo = 0
  const clipRows = []
  const shotPositions = []
  ordered.forEach((item, i) => {
    if (item.type === 'clip') {
      clipNo += 1
      clipRows.push({
        id: item.seg.stepId,
        demo_id: demoId,
        position: basePos + i,
        image_url: result.posters?.[item.seg.stepId] || '',
        image_width: result.width || null,
        image_height: result.height || null,
        title: `Clip ${clipNo}`,
        hotspots: [],
        media_kind: 'clip',
        clip: { src: result.url, in: item.seg.in, out: item.seg.out, speed: 1 },
      })
    } else {
      shotPositions.push({ id: item.marker.id, position: basePos + i })
    }
  })

  if (clipRows.length) {
    // ignore-duplicates makes a retry that already inserted these rows a no-op.
    const ins = await authedFetch(`${base}/rest/v1/demo_steps?on_conflict=id`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'return=minimal, resolution=ignore-duplicates',
      },
      body: JSON.stringify(clipRows),
    })
    if (!ins.ok) throw new Error(`Could not create the clip steps (${ins.status})`)
  }
  for (const sp of shotPositions) {
    await authedFetch(`${base}/rest/v1/demo_steps?id=eq.${sp.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ position: sp.position }),
    }).catch(() => {}) // a still keeping its append-position is not worth failing over
  }

  // 4. Done — the recorder is no longer needed; drop straight into the editor.
  await chrome.offscreen.closeDocument().catch(() => {})
  await chrome.storage.local.remove('videoSession')
  await chrome.storage.local.set({
    videoIngest: { phase: 'done', clips: clipRows.length, shots: shots.length },
  })
  const appUrl = (conn.appUrl || 'https://app.demostacker.com').replace(/\/$/, '')
  chrome.tabs.create({ url: `${appUrl}/studio/edit/?id=${demoId}` })
}

async function setIngestError(message) {
  await chrome.storage.local.set({ videoIngest: { phase: 'error', error: message } })
}

// Like authedFetch's token handling, but returns credentials for the offscreen
// doc (which cannot reach chrome.storage). Refresh proactively when the token is
// within 5 minutes of expiry — a long video upload must not straddle expiry.
async function getFreshAuth(demoId) {
  const conn = await getConnection()
  if (!conn.accessToken || !conn.supabaseUrl) throw new Error('Not connected to DemoStacker')
  let token = conn.accessToken
  let expiresAt = conn.expiresAt || null
  if (conn.refreshToken && conn.expiresAt && conn.expiresAt - Date.now() / 1000 < 300) {
    try {
      token = await refreshAccessToken()
      expiresAt = (await getConnection()).expiresAt || null
    } catch (e) {
      // Refresh rejected + token already lapsed = the upload cannot succeed.
      // Surface the fix (reconnect, then retry — the recording is retained)
      // instead of letting Storage answer with an opaque 400.
      if (e.message === 'SESSION_EXPIRED' && tokenExpired(conn)) throw new Error(RECONNECT_MSG)
      /* not lapsed yet — the stale token may still work */
    }
  }
  const userId = conn.user?.id || userIdFromToken(token)
  if (!userId) throw new Error('Could not resolve account — reconnect to DemoStacker')
  return {
    token,
    supabaseUrl: conn.supabaseUrl.replace(/\/$/, ''),
    anonKey: conn.anonKey || '',
    userId,
    demoId,
    expiresAt,
  }
}

async function ensureOffscreenDocument() {
  if (await chrome.offscreen.hasDocument()) return
  await chrome.offscreen.createDocument({
    url: 'offscreen/offscreen.html',
    reasons: ['USER_MEDIA'],
    justification: 'Record the current tab as video for a Video Mix demo session',
  })
}

function sendToOffscreen(msg) {
  return chrome.runtime
    .sendMessage({ target: 'offscreen', ...msg })
    .catch((e) => ({ ok: false, error: e?.message || 'Recorder not available' }))
}

// If the browser (not just this worker) restarted mid-recording, the offscreen
// document — and the recording — are gone. Surface that instead of leaving the
// panel stuck on a recording view for a session that no longer exists.
;(async () => {
  try {
    const { videoSession } = await chrome.storage.local.get('videoSession')
    if (videoSession && !(await chrome.offscreen.hasDocument())) {
      await chrome.storage.local.remove('videoSession')
      await chrome.storage.local.set({
        recording: false,
        videoIngest: { phase: 'error', error: 'The recording was interrupted before it could be saved.' },
      })
      chrome.action.setBadgeText({ text: '' }).catch(() => {})
    }
  } catch { /* offscreen API unavailable — nothing to reconcile */ }
})()

// Auth handshake — the DemoStacker /extension-auth page calls
// chrome.runtime.sendMessage(extensionId, { type: 'AUTH_TOKEN', ... }).
chrome.runtime.onMessageExternal.addListener((msg, sender, respond) => {
  if (msg.type === 'AUTH_TOKEN' && msg.accessToken && msg.supabaseUrl) {
    // The refresh token + expiry let the background keep the session alive without
    // reconnecting (see refreshAccessToken). Demo choice now happens in the panel,
    // so the handshake no longer carries a demoId — but keep it optional so an
    // older app build that still sends one keeps working.
    ;(async () => {
      const prev = await getConnection()
      const sameUser = !!msg.user?.id && prev.user?.id === msg.user.id
      const patch = {
        accessToken: msg.accessToken,
        refreshToken: msg.refreshToken || null,
        expiresAt: msg.expiresAt || null,
        supabaseUrl: msg.supabaseUrl,
        anonKey: msg.anonKey || '',
        appUrl: msg.appUrl || (sender.origin ?? ''),
        // Merge on a same-account reconnect: the handshake user is only
        // {id, email}, and demoTitle lives alongside it.
        user: sameUser ? { ...(prev.user || {}), ...msg.user } : msg.user || null,
      }
      // Reconnecting as the same account (e.g. to recover from a revoked session
      // mid-save) keeps the active demo and this session's screens; a different
      // account — or an old app build that pins a demoId — starts clean.
      if (!sameUser || msg.demoId) {
        patch.activeDemoId = msg.demoId || null
        patch.activeDemoType = msg.demoType || null
        patch.sessionScreens = []
      }
      await chrome.storage.local.set(patch)
      respond({ ok: true })
    })()
    return true
  }
  return undefined
})
