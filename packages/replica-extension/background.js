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

  // Upload a captured screen to DemoStacker.
  if (msg.type === 'UPLOAD_SCREEN') {
    getConnection().then(async (conn) => {
      if (!conn.accessToken || !conn.supabaseUrl) {
        respond({ ok: false, error: 'Not connected to DemoStacker' })
        return
      }
      if (!conn.activeDemoId) {
        respond({ ok: false, error: 'No active demo selected' })
        return
      }
      // Bound the upload so a stalled/oversized request always settles — the
      // screen HTML carries inlined assets and can be large. Without this the
      // content script's callback never fires and the recorder bar hangs.
      const ctrl = new AbortController()
      const timeout = setTimeout(() => ctrl.abort(), 30000)
      try {
        let response
        try {
          response = await fetch(functionUrl(conn.supabaseUrl, 'replica-screens'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: conn.anonKey || '',
              Authorization: `Bearer ${conn.accessToken}`,
            },
            body: JSON.stringify({ demoId: conn.activeDemoId, screen: msg.screen }),
            signal: ctrl.signal,
          })
        } finally {
          clearTimeout(timeout)
        }
        if (response.status === 413) throw new Error('Screen too large to upload')
        if (!response.ok) throw new Error(`API error: ${response.status}`)
        const result = await response.json()
        // Track the session screen list locally for the popup.
        const { sessionScreens = [] } = await chrome.storage.local.get('sessionScreens')
        sessionScreens.push({ id: msg.screen.id, label: msg.screen.label, capturedAt: msg.screen.capturedAt })
        await chrome.storage.local.set({ sessionScreens })
        respond({ ok: true, result })
      } catch (e) {
        const error = e.name === 'AbortError' ? 'Upload timed out' : e.message
        respond({ ok: false, error })
      }
    })
    return true
  }

  return undefined
})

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
