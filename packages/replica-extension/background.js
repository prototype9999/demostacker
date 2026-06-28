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

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  // Create a new demo (name + type) from the popup and make it the active target.
  if (msg.type === 'CREATE_DEMO') {
    createDemoRow(msg.name, msg.demoType)
      .then((demo) => respond({ ok: true, demo }))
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
        if (!meta) throw new Error('No screenshot metadata')
        if (received !== total) throw new Error('Incomplete upload — please retry')
        const result = await storeStep(meta, chunks.join(''))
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
    const up = await fetch(`${base}/storage/v1/object/media/${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${conn.accessToken}`,
        apikey: conn.anonKey || '',
        'Content-Type': 'image/png',
        'x-upsert': 'true',
      },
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
  const insert = await fetch(`${base}/rest/v1/demo_steps`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: conn.anonKey || '',
      Authorization: `Bearer ${conn.accessToken}`,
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
  await fetch(`${base}/rest/v1/demos?id=eq.${conn.activeDemoId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      apikey: conn.anonKey || '',
      Authorization: `Bearer ${conn.accessToken}`,
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ updated_at: new Date().toISOString() }),
  }).catch(() => {})

  // 4. Track this session's screens locally for the popup.
  const { sessionScreens = [] } = await chrome.storage.local.get('sessionScreens')
  sessionScreens.push({ id: meta.id, label: meta.label, capturedAt: meta.capturedAt })
  await chrome.storage.local.set({ sessionScreens })
  return { id: meta.id, position }
}

// Highest existing step position + 1 (0 for the first), so extension captures
// append after any steps already on the demo.
async function nextStepPosition(base, conn) {
  try {
    const r = await fetch(
      `${base}/rest/v1/demo_steps?demo_id=eq.${conn.activeDemoId}&select=position&order=position.desc&limit=1`,
      { headers: { apikey: conn.anonKey || '', Authorization: `Bearer ${conn.accessToken}` } },
    )
    if (!r.ok) return 0
    const rows = await r.json()
    const max = Array.isArray(rows) && rows[0] ? Number(rows[0].position) : -1
    return Number.isFinite(max) ? max + 1 : 0
  } catch {
    return 0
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
  const demoType = type === 'video' ? 'video' : 'replica'
  const title = (name || '').trim() || 'Untitled demo'

  const r = await fetch(`${base}/rest/v1/demos`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: conn.anonKey || '',
      Authorization: `Bearer ${conn.accessToken}`,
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
    sessionScreens: [],
    user: { ...(conn.user || {}), id: userId, demoTitle: demo.title },
  })
  return { id: demo.id, title: demo.title }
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
