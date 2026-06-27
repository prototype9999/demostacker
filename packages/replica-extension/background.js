// Background service worker. Three responsibilities:
//   1. CORS bridge — fetch cross-origin CSS/fonts on behalf of the content script.
//   2. API upload — push captured screens to DemoStacker (a Supabase Edge Function).
//   3. Auth handshake — receive the session token from the DemoStacker web app.
//
// DemoStacker is a static-export app, so the server-side "API" is a Supabase Edge
// Function. The web client and this extension both write via the user's JWT, so
// row-level security enforces ownership — no service key ever reaches the browser.

// connection = { supabaseUrl, anonKey, accessToken, activeDemoId, appUrl, user }
async function getConnection() {
  return new Promise((resolve) => {
    chrome.storage.local.get(
      ['supabaseUrl', 'anonKey', 'accessToken', 'activeDemoId', 'appUrl', 'user'],
      (data) => resolve(data),
    )
  })
}

function functionUrl(supabaseUrl, name) {
  return `${supabaseUrl.replace(/\/$/, '')}/functions/v1/${name}`
}

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  // CORS bridge — fetch a URL on behalf of the content script.
  if (msg.type === 'FETCH_URL') {
    fetch(msg.url, { credentials: 'omit' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.text()
      })
      .then((text) => respond({ ok: true, text }))
      .catch((e) => respond({ ok: false, error: e.message }))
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

// Receive a captured screen streamed over a Port. A self-contained capture can be
// tens to hundreds of MB — past the 64 MiB single-message cap — so the content
// script slices the HTML into sub-cap chunks. We reassemble them here, then store
// the HTML in Supabase Storage (which handles large files, unlike the Edge
// Function's small request-body limit) and record a metadata row.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'upload-screen') return
  let meta = null
  let total = 0
  let received = 0
  const chunks = []

  port.onMessage.addListener(async (msg) => {
    if (msg.kind === 'meta') {
      meta = msg.screen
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
        if (!meta) throw new Error('No screen metadata')
        if (received !== total) throw new Error('Incomplete upload — please retry')
        const result = await storeScreen(meta, chunks.join(''))
        safePost(port, { kind: 'result', ok: true, result })
      } catch (e) {
        safePost(port, { kind: 'result', ok: false, error: e.message })
      }
    }
  })
})

// Receive a live capture (entry HTML + network log) streamed over a Port, then
// store both blobs in Storage and upsert the live_captures row.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'upload-live') return
  let meta = null
  const entry = []
  const log = []

  port.onMessage.addListener(async (msg) => {
    if (msg.kind === 'meta') { meta = msg; return }
    if (msg.kind === 'entry') { entry[msg.index] = msg.data; return }
    if (msg.kind === 'log') { log[msg.index] = msg.data; return }
    if (msg.kind === 'end') {
      try {
        if (!meta) throw new Error('No capture metadata')
        const result = await storeLiveCapture(meta, entry.join(''), log.join(''))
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

// Upload one object to the public `media` bucket. Bounded so a stalled/oversized
// request always settles. Shared by replica + live capture storage.
async function uploadMediaObject(base, conn, path, body) {
  const ctrl = new AbortController()
  const timeout = setTimeout(() => ctrl.abort(), 120000)
  try {
    const up = await fetch(`${base}/storage/v1/object/media/${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${conn.accessToken}`,
        apikey: conn.anonKey || '',
        'Content-Type': 'application/gzip',
        'x-upsert': 'true',
      },
      body,
      signal: ctrl.signal,
    })
    if (up.status === 413) throw new Error('Capture too large to upload')
    if (!up.ok) throw new Error(`Storage error: ${up.status}`)
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Upload timed out')
    throw e
  } finally {
    clearTimeout(timeout)
  }
  return `${base}/storage/v1/object/public/media/${path}`
}

// Store a live capture: gzip + upload the entry HTML and network log, upsert the
// live_captures row, and flag the demo as a 'live' capture so the viewer dispatches
// to the replay player. Throws with a user-facing message on any failure.
async function storeLiveCapture(meta, entryHtml, logJson) {
  const conn = await getConnection()
  if (!conn.accessToken || !conn.supabaseUrl) throw new Error('Not connected to DemoStacker')
  if (!conn.activeDemoId) throw new Error('No active demo selected')
  const userId = conn.user?.id || userIdFromToken(conn.accessToken)
  if (!userId) throw new Error('Could not resolve account — reconnect to DemoStacker')

  const base = conn.supabaseUrl.replace(/\/$/, '')
  const demoId = conn.activeDemoId
  const entryUrl = await uploadMediaObject(base, conn, `${userId}/demos/${demoId}/live/entry.html.gz`, await gzip(entryHtml))
  const logUrl = await uploadMediaObject(base, conn, `${userId}/demos/${demoId}/live/log.json.gz`, await gzip(logJson))

  const restHeaders = {
    'Content-Type': 'application/json',
    apikey: conn.anonKey || '',
    Authorization: `Bearer ${conn.accessToken}`,
  }
  // Replace any existing row, then insert. A PostgREST upsert (on_conflict) takes
  // an INSERT…ON CONFLICT path that RLS rejects with 403 on an existing row; a
  // delete + plain insert each satisfy the row-level policy cleanly.
  await fetch(`${base}/rest/v1/live_captures?demo_id=eq.${demoId}`, {
    method: 'DELETE',
    headers: { ...restHeaders, Prefer: 'return=minimal' },
  })
  const rec = await fetch(`${base}/rest/v1/live_captures`, {
    method: 'POST',
    headers: { ...restHeaders, Prefer: 'return=minimal' },
    body: JSON.stringify({
      demo_id: demoId,
      entry_url: entryUrl,
      log_url: logUrl,
      base_url: meta.baseUrl || null,
      captured_at: new Date().toISOString(),
    }),
  })
  if (!rec.ok) throw new Error(`Live record error: ${rec.status}`)

  // Flag the demo so /d and /s render the live replay player.
  await fetch(`${base}/rest/v1/demos?id=eq.${demoId}`, {
    method: 'PATCH',
    headers: { ...restHeaders, Prefer: 'return=minimal' },
    body: JSON.stringify({ demo_type: 'live' }),
  })
  return { ok: true }
}

// Store one captured screen: upload the full HTML to the public `media` bucket,
// then record a metadata row (with the storage URL) via the replica-screens
// function. Throws with a user-facing message on any failure.
async function storeScreen(meta, html) {
  const conn = await getConnection()
  if (!conn.accessToken || !conn.supabaseUrl) throw new Error('Not connected to DemoStacker')
  if (!conn.activeDemoId) throw new Error('No active demo selected')
  // The media bucket's RLS requires the first path segment to be the user's id.
  // Prefer the stored id; fall back to the JWT's `sub` (the same id RLS checks)
  // so connections made before the id was captured still work.
  const userId = conn.user?.id || userIdFromToken(conn.accessToken)
  if (!userId) throw new Error('Could not resolve account — reconnect to DemoStacker')

  const base = conn.supabaseUrl.replace(/\/$/, '')
  // Stored gzipped: HTML compresses heavily (repeated markup/CSS), shrinking a
  // heavy capture ~5-10x so it fits well under the bucket's per-file size limit.
  // The editor inflates it on read (see loadScreenHtml).
  const path = `${userId}/demos/${conn.activeDemoId}/replica/${meta.id}.html.gz`
  const body = await gzip(html)

  // 1. Upload the gzipped HTML to Storage. Bounded so a stalled/oversized request
  //    always settles rather than hanging the recorder bar.
  const ctrl = new AbortController()
  const timeout = setTimeout(() => ctrl.abort(), 120000)
  try {
    const up = await fetch(`${base}/storage/v1/object/media/${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${conn.accessToken}`,
        apikey: conn.anonKey || '',
        'Content-Type': 'application/gzip',
        'x-upsert': 'true',
      },
      body,
      signal: ctrl.signal,
    })
    if (up.status === 413) throw new Error('Screen too large to upload')
    if (!up.ok) throw new Error(`Storage error: ${up.status}`)
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Upload timed out')
    throw e
  } finally {
    clearTimeout(timeout)
  }
  const htmlUrl = `${base}/storage/v1/object/public/media/${path}`

  // 2. Record the screen row — metadata only, so this body is tiny.
  const response = await fetch(functionUrl(conn.supabaseUrl, 'replica-screens'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: conn.anonKey || '',
      Authorization: `Bearer ${conn.accessToken}`,
    },
    body: JSON.stringify({
      demoId: conn.activeDemoId,
      screen: { id: meta.id, label: meta.label, html_url: htmlUrl, capturedAt: meta.capturedAt, baseUrl: meta.baseUrl },
    }),
  })
  if (!response.ok) throw new Error(`API error: ${response.status}`)
  const result = await response.json()

  // 3. Track this session's screens locally for the popup.
  const { sessionScreens = [] } = await chrome.storage.local.get('sessionScreens')
  sessionScreens.push({ id: meta.id, label: meta.label, capturedAt: meta.capturedAt })
  await chrome.storage.local.set({ sessionScreens })
  return result
}

// gzip a string to bytes using the platform CompressionStream (available in the
// service worker). Returns an ArrayBuffer suitable as a fetch body.
async function gzip(str) {
  const compressed = new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Response(compressed).arrayBuffer()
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
    chrome.storage.local.set(
      {
        accessToken: msg.accessToken,
        supabaseUrl: msg.supabaseUrl,
        anonKey: msg.anonKey || '',
        activeDemoId: msg.demoId || null,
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
