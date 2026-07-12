// On-page capture bar for "session" mode. Rendered by the content script in a
// closed-ish shadow root (so page CSS can't bleed in) whenever chrome.storage's
// `recording` flag is set. Each click captures the current page — a
// permission-compliant alternative to auto-capture-on-navigation, which would
// need webNavigation/tabs (deliberately excluded from the manifest).

import { captureActiveStep } from './capture/dispatch.js'
import { uploadStep } from './upload.js'

const HOST_ID = 'replica-recorder-bar-host'
let host = null

export function initRecorderBar() {
  // Video Mix sessions are recorded as real video from the side panel (tab
  // capture) — the bar must stay off the page or it would be baked into the
  // recording. Mount only for click-to-capture demo types, and re-check when
  // either the recording flag or the active demo's type changes.
  const reconcile = () => {
    chrome.storage.local.get(['recording', 'activeDemoType'], (d) => {
      if (d.recording && d.activeDemoType !== 'video') mountBar()
      else unmountBar()
    })
  }
  reconcile()
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.recording || changes.activeDemoType) reconcile()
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
      .progress { width:72px; height:4px; border-radius:999px; background:rgba(255,255,255,.18); overflow:hidden; display:none; }
      .progress.on { display:inline-block; }
      .progress .fill { height:100%; width:0%; background:#FA7A05; border-radius:999px; transition:width .15s ease; }
      .pct { font-size:11px; font-weight:700; font-variant-numeric:tabular-nums; color:#FFB066; min-width:30px; display:none; }
      .pct.on { display:inline-block; }
    </style>
    <div class="bar">
      <span class="rec"><span class="dot"></span>REC</span>
      <span class="count" id="count">0</span>
      <span class="status" id="status"></span>
      <span class="progress" id="progress"><span class="fill" id="progress-fill"></span></span>
      <span class="pct" id="pct"></span>
      <span class="sep"></span>
      <button class="cap" id="cap">Capture screen</button>
      <button class="stop" id="stop">Stop &amp; review</button>
    </div>`
  document.documentElement.appendChild(host)

  const $ = (id) => shadow.getElementById(id)
  const setStatus = (s) => {
    const el = $('status')
    el.textContent = s
    el.style.color = '' // clear any warning tint from a previous capture
    el.title = ''
  }
  // A capture that succeeded but may not look right (canvas charts, cross-origin
  // frames, blocked styling): keep the ✓ but tint amber and show the note. The bar
  // has room to grow; full detail also goes to the console and the element title.
  const setWarnStatus = (warnings) => {
    const el = $('status')
    const first = warnings[0] || ''
    el.textContent = 'Captured ✓ · ⚠ ' + (first.length > 80 ? first.slice(0, 79) + '…' : first)
    el.style.color = '#FFC061'
    el.title = warnings.join('\n\n')
    console.warn('[DemoStacker] Sandbox capture notes:\n- ' + warnings.join('\n- '))
  }
  const showProgress = (on) => {
    $('progress').classList.toggle('on', on)
    $('pct').classList.toggle('on', on)
    if (!on) { $('progress-fill').style.width = '0%'; $('pct').textContent = '' }
  }
  // Reflect both a bar fill and a numeric percentage so long captures (especially
  // Sandbox, which inlines many assets) show how far along they are.
  const setProgress = (frac) => {
    const clamped = Math.max(0, Math.min(1, frac))
    $('progress-fill').style.width = `${clamped * 100}%`
    $('pct').textContent = `${Math.round(clamped * 100)}%`
  }

  $('cap').addEventListener('click', async () => {
    $('cap').disabled = true
    setStatus('Capturing…')
    showProgress(true)
    try {
      // Screenshot demos take a full-page image; sandbox demos serialise the DOM
      // into a self-contained HTML clone. captureActiveStep picks by demo type.
      // Sandbox capture fetches many assets, so report progress as it inlines them.
      const step = await captureActiveStep(
        document.title || location.hostname || 'Screen',
        (done, total) => setProgress(total ? done / total : 0),
      )
      setStatus('Uploading…')
      setProgress(0)
      // uploadStep streams the (potentially large) payload to the background over a
      // chunked Port and self-bounds with a timeout, so the bar always settles.
      const res = await uploadStep(step, (sent, total) => setProgress(total ? sent / total : 1))
      $('cap').disabled = false
      showProgress(false)
      if (res.ok) {
        // Surface the serialiser diagnostics so a heavy/partial sandbox capture is
        // visible rather than a silent mystery. A plain-language warning (canvas
        // charts, cross-origin frames, blocked styling) takes precedence over the
        // asset counts so the user notices the caveat.
        if (step.warnings && step.warnings.length) {
          setWarnStatus(step.warnings)
        } else {
          const s = step.stats
          setStatus(s ? `Captured ✓ (${s.inlined} assets${s.skippedLarge ? `, ${s.skippedLarge} skipped` : ''})` : 'Captured ✓')
        }
        refreshCount()
      } else setStatus(res.error || 'Failed')
    } catch (e) {
      $('cap').disabled = false
      showProgress(false)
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
