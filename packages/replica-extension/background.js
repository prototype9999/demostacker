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
    const r = await fetch(`${base}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: c.anonKey || '' },
      body: JSON.stringify({ refresh_token: c.refreshToken }),
    })
    if (!r.ok) throw new Error('SESSION_EXPIRED')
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

// fetch() against Supabase (REST + Storage) with the user's JWT, transparently
// refreshing on expiry. Injects Authorization + apikey so callers pass only their
// own headers (Content-Type, Prefer, x-upsert…). Refreshes proactively when the
// token is within 60s of expiry, and reactively once on a 401. expires_at is epoch
// SECONDS, so compare against Date.now()/1000.
async function authedFetch(url, opts = {}) {
  const conn = await getConnection()
  if (!conn.accessToken || !conn.supabaseUrl) throw new Error('Not connected to DemoStacker')
  let token = conn.accessToken
  if (conn.refreshToken && conn.expiresAt && conn.expiresAt - Date.now() / 1000 < 60) {
    try { token = await refreshAccessToken() } catch { /* try the stale token, may still work */ }
  }
  const run = (tok) =>
    fetch(url, {
      ...opts,
      headers: { ...(opts.headers || {}), Authorization: `Bearer ${tok}`, apikey: conn.anonKey || '' },
    })
  let res = await run(token)
  if (res.status === 401 && conn.refreshToken) {
    let fresh
    try { fresh = await refreshAccessToken() } catch { throw new Error('Session expired — reconnect to DemoStacker') }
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
  //    settles rather than hanging the recorder bar.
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

// Auth handshake — the DemoStacker /extension-auth page calls
// chrome.runtime.sendMessage(extensionId, { type: 'AUTH_TOKEN', ... }).
chrome.runtime.onMessageExternal.addListener((msg, sender, respond) => {
  if (msg.type === 'AUTH_TOKEN' && msg.accessToken && msg.supabaseUrl) {
    // The refresh token + expiry let the background keep the session alive without
    // reconnecting (see refreshAccessToken). Demo choice now happens in the panel,
    // so the handshake no longer carries a demoId — but keep it optional so an
    // older app build that still sends one keeps working.
    chrome.storage.local.set(
      {
        accessToken: msg.accessToken,
        refreshToken: msg.refreshToken || null,
        expiresAt: msg.expiresAt || null,
        supabaseUrl: msg.supabaseUrl,
        anonKey: msg.anonKey || '',
        activeDemoId: msg.demoId || null,
        activeDemoType: msg.demoType || null,
        appUrl: msg.appUrl || (sender.origin ?? ''),
        user: msg.user || null,
        sessionScreens: [],
      },
      () => respond({ ok: true }),
    )
    return true
  }
  return undefined
})
