// On-page capture bar for "session" mode. Rendered by the content script in a
// closed-ish shadow root (so page CSS can't bleed in) whenever chrome.storage's
// `recording` flag is set. Each click captures the current page — a
// permission-compliant alternative to auto-capture-on-navigation, which would
// need webNavigation/tabs (deliberately excluded from the manifest).

import { captureScreen } from './capture/serialiser.js'

const HOST_ID = 'replica-recorder-bar-host'
let host = null

export function initRecorderBar() {
  chrome.storage.local.get(['recording'], (d) => { if (d.recording) mountBar() })
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.recording) {
      if (changes.recording.newValue) mountBar()
      else unmountBar()
    }
    if (changes.sessionScreens && host) refreshCount()
  })
}

function unmountBar() {
  if (host) { host.remove(); host = null }
}

function mountBar() {
  if (host) return
  // A previous injection of the content script may already own a bar in the DOM
  // (this module's `host` is per-injection, but the element is page-global). Adopt
  // it instead of stacking a second bar on top.
  const existing = document.getElementById(HOST_ID)
  if (existing) { host = existing; refreshCount(); return }
  host = document.createElement('div')
  host.id = HOST_ID
  host.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483647;'
  const shadow = host.attachShadow({ mode: 'open' })
  shadow.innerHTML = `
    <style>
      .bar { display:flex; align-items:center; gap:12px; font-family:system-ui,sans-serif;
             background:#141B29; color:#fff; padding:9px 12px 9px 14px; border-radius:999px;
             box-shadow:0 18px 44px -14px rgba(0,0,0,.6); font-size:13px; }
      .rec { display:flex; align-items:center; gap:7px; font-weight:700; }
      .dot { width:9px; height:9px; border-radius:999px; background:#FA7A05; animation:pulse 1.4s infinite; }
      @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.3} }
      .count { background:rgba(255,255,255,.14); border-radius:999px; padding:2px 9px; font-weight:700; font-variant-numeric:tabular-nums; }
      .sep { width:1px; height:20px; background:rgba(255,255,255,.18); }
      button { font-family:inherit; font-size:13px; font-weight:700; border:none; border-radius:999px;
               padding:8px 14px; cursor:pointer; }
      .cap { background:#FA7A05; color:#fff; }
      .cap:disabled { opacity:.6; cursor:default; }
      .stop { background:rgba(255,255,255,.12); color:#fff; }
      .status { font-size:11px; color:rgba(255,255,255,.7); min-width:64px; }
    </style>
    <div class="bar">
      <span class="rec"><span class="dot"></span>REC</span>
      <span class="count" id="count">0</span>
      <span class="status" id="status"></span>
      <span class="sep"></span>
      <button class="cap" id="cap">Capture screen</button>
      <button class="stop" id="stop">Stop &amp; review</button>
    </div>`
  document.documentElement.appendChild(host)

  const $ = (id) => shadow.getElementById(id)
  const setStatus = (s) => { $('status').textContent = s }

  $('cap').addEventListener('click', async () => {
    $('cap').disabled = true
    setStatus('Capturing…')
    try {
      const screen = await captureScreen(document.title || location.hostname || 'Screen')
      setStatus('Uploading…')
      // Safety net: ensure the bar always leaves the in-progress state even if the
      // upload response is somehow never delivered.
      let settled = false
      const finish = (status) => {
        if (settled) return
        settled = true
        clearTimeout(guard)
        $('cap').disabled = false
        setStatus(status)
      }
      const guard = setTimeout(() => finish('Upload timed out'), 35000)
      chrome.runtime.sendMessage({ type: 'UPLOAD_SCREEN', screen }, (res) => {
        if (chrome.runtime.lastError) { finish(chrome.runtime.lastError.message); return }
        if (res?.ok) { finish('Captured ✓'); refreshCount() }
        else finish(res?.error || 'Failed')
      })
    } catch (e) {
      $('cap').disabled = false
      setStatus(e.message)
    }
  })

  $('stop').addEventListener('click', () => {
    chrome.storage.local.set({ recording: false })
    chrome.storage.local.get(['appUrl', 'activeDemoId'], (d) => {
      if (d.appUrl && d.activeDemoId) {
        window.open(`${d.appUrl.replace(/\/$/, '')}/studio/edit/?id=${d.activeDemoId}`, '_blank')
      }
    })
  })

  refreshCount()
}

function refreshCount() {
  if (!host) return
  chrome.storage.local.get(['sessionScreens'], (d) => {
    const el = host.shadowRoot && host.shadowRoot.getElementById('count')
    if (el) el.textContent = String((d.sessionScreens || []).length)
  })
}
