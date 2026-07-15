# Changelog — DemoStacker Replica extension

Versioning follows the `manifest.json` `version` field (the number the Chrome Web
Store ships). Bump it in **both** `manifest.json` and `package.json` with every
release, and add an entry here.

## 2.2.1

- **Session screenshots get distinct names.** Labels now come from the page or
  recorded tab's title *at the moment of capture* — Video Mix used the title
  frozen at session start, so every shot in a session shared one name — and
  repeats within a session are numbered: "DemoStacker", "DemoStacker · 2",
  "DemoStacker · 3". Step titles remain editable in the editor.

## 2.2.0

- **Session capture moved into the side panel — the on-page bar is gone.** The
  floating "Capture screen" bar could sneak into full-page screenshots and
  Sandbox clones. Standard and Sandbox sessions now work like Video Mix ones:
  the panel is the whole capture UI, with a primary **Capture screen** button,
  a live status line (capturing/uploading progress, capture warnings) and the
  running screen count. Nothing is drawn on the page anymore, so no control can
  ever appear inside a capture. One side effect: stopping a session from the
  panel lands on the review view instead of auto-opening the editor tab (open
  it from there with one click).
- **Shift+C captures a screenshot from the keyboard** — in Standard, Sandbox
  *and* Video Mix sessions. Hover the element you want (a tooltip, a menu, a
  cursor-dependent label) and press Shift+C without moving the mouse; moving to
  a capture button used to dismiss exactly the state you were trying to shoot.
  The shortcut only works while a session is recording, is ignored while typing
  in a field, and works both on the page and with the panel focused. The
  panel's capture buttons carry a **Shift+C keycap** so the shortcut is
  discoverable where the click would happen.
- **A remappable browser-wide capture shortcut** (default **Alt+Shift+C**, via
  Chrome's extension commands) triggers the same capture — change it to any
  combination you like at `chrome://extensions/shortcuts`.
- Full-page screenshot captures now report per-band stitching progress in the
  panel (previously only Sandbox captures showed progress).

## 2.1.3

- **Recovers clearly when the DemoStacker session is revoked mid-save.** If the
  auth token dies while a Video Mix recording uploads (e.g. you signed out of
  the web app), the panel now says so and leads with a **Reconnect DemoStacker**
  button instead of retrying into the same error; the recording is kept until
  it stores successfully.

## 2.1.2

- **Fixes "Error starting tab capture" after picking a tab in the share
  dialog.** Chrome binds a share-picker stream to the document that opened the
  picker, so the background recorder was never allowed to consume it. In the
  picker fallback the side panel now records the stream itself and relays the
  encoded chunks to the extension's background buffer as they're produced —
  same quality, same upload pipeline. If the panel is closed mid-recording,
  everything already relayed (all but the last second) is saved and the
  session finishes automatically. Clicking Chrome's own "Stop sharing" bar now
  also ends the session cleanly.
- Any failure of silent tab capture now falls back to the share picker (not
  just the "not invoked" case).

## 2.1.1

- **Fixes "Chrome blocked recording this tab" when starting a Video Mix
  session.** Silent tab capture only works on a tab where the extension was
  just invoked (a toolbar click), and Chrome drops that grant whenever you
  navigate or switch tabs — which is exactly how a docked side panel gets used.
  When the silent path is blocked, the extension now automatically opens
  Chrome's standard share picker instead: pick the tab (or a window/screen)
  once and recording starts. New permission: `desktopCapture` (powers the
  picker fallback).

## 2.1.0

- **Video Mix demos now record real video.** Starting a session on a Video Mix
  demo records the tab as video (via Chrome tab capture — no share dialog, and
  navigation within the tab stays in the recording). The side panel becomes the
  recording control room: a live elapsed timer, a **Capture clip** button that
  marks where one clip ends and the next begins, and a **Capture screenshot**
  button that grabs a still frame — with every clip and screenshot appearing in
  a live sequence as you go. Stopping uploads the full recording as the demo's
  source video and creates the clip and still steps in order, ready to edit in
  the Video Mix editor.
- **Fixes the on-page capture bar appearing during Video Mix sessions.** The
  floating "Capture screen" bar is for click-to-capture demos; it no longer
  mounts while a Video Mix session records (it would have been visible inside
  the recording).
- New permissions: `tabCapture` (record the tab) and `offscreen` (keep the
  recorder alive independent of the side panel).

## 2.0.1

- **Fixes 404 errors from captured SPA pages.** Sandbox capture stripped the page's
  scripts but left its `<link rel="preload">` / `modulepreload` / `prefetch` resource
  hints, which pointed at the app's JS bundles. In the clone those bundles no longer
  exist, so the browser fired failing requests (e.g. `mstr-vi-react-*.js` 404s on the
  MicroStrategy / Strategy Library). Those hints — plus leftover icons/manifests — are
  now removed, so the clone loads cleanly.
- **Plain-language capture warnings.** When a page contains things Sandbox capture
  can't fully reproduce — charts drawn on a `<canvas>`, content embedded from another
  site (cross-origin iframes), or many blocked stylesheets — the capture now still
  succeeds but shows a short amber note explaining why the clone may look incomplete,
  instead of leaving you to guess.

## 2.0.0

- **Redesigned as a Chrome side panel.** The extension now opens as a full-height
  panel docked to the right (like Claude in Chrome) instead of a small popup. A
  single click on the toolbar icon opens it, and it stays docked while you browse —
  no more reopening it on every navigation. Built on the DemoStacker design system.
- **Standard / Video / Sandbox in one place.** Creating a new demo now offers a
  Standard, Video Mix, or Sandbox pill (Standard capture — a clickable screenshot
  walkthrough — is new to the extension).
- **New demo vs. Add to existing.** Pick a fresh demo or capture into one you
  already have, chosen from a list of your demos labelled by type.
- **Fixes "Could not create demo (401)".** The stored session used to expire after
  ~1h with no way to refresh, so creating a Video Mix (or any upload) failed with a
  401. The extension now keeps the session alive with a refresh token — refreshing
  proactively and retrying once on a 401 — so all three modes work reliably.
- **Capture progress percentage.** The on-page capture bar now shows a live `NN%`
  during capture and upload, which matters most for Sandbox captures that inline
  many page assets.
- **Simpler authorization.** The web sign-in screen is now a single Authorize step;
  you choose which demo to build inside the panel afterwards.

## 1.2.1

- **Captures are now gzipped in storage.** The HTML is compressed before upload
  (and inflated in the editor on read), which shrinks a heavy capture roughly
  5–10×. This keeps large dashboards like MicroStrategy comfortably under the
  storage per-file size limit — often without needing a higher limit at all — with
  no loss of fidelity.

## 1.2.0

- **Large, heavy apps now capture.** Captures of asset-dense apps (e.g.
  MicroStrategy Library, with dozens of visualization plugins and canvas charts)
  produced a self-contained HTML blob bigger than Chrome's 64 MiB
  `runtime.sendMessage` limit, so the upload silently failed and the recorder bar
  hung until it reported "Upload timed out". The screen is now streamed to the
  background over a chunked Port (no single-message cap) and stored in Supabase
  **Storage** instead of a size-limited database row, so big captures go through.
- **Higher-fidelity captures.** The per-image inline cap was raised from 500 KB to
  5 MB now that captures land in Storage, so large images render instead of
  falling back to a placeholder.
- **Clear failure when a screen is genuinely too big.** If a capture exceeds the
  storage bucket's per-file limit it now fails immediately with
  "Screen too large (N MB)…" instead of a 35-second hang.

## 1.1.1

- **Capture size now actually resizes the window.** The previous build sent the
  resize but combined the un-maximize and the new dimensions into a single
  `chrome.windows.update` call — Chrome ignores width/height when it's also
  changing window state, so a maximized window (the common case) never moved. The
  resize now un-maximizes first, then applies the bounds anchored at the top-left
  so the full requested width fits on screen.
- **Routine font/image misses no longer show up as extension "Errors."** When a
  captured page references fonts or background images that 404 or are CORS-blocked
  (e.g. MicroStrategy's vendored Google Fonts), the summary is logged at `debug`
  level instead of `warn`, so it stays out of Chrome's extension Errors panel. The
  capture itself is unaffected — those assets fall back to a system font, exactly
  as the live site does.

## 1.1.0

- **Logged-in apps now capture with their styling.** Same-origin assets (fonts,
  icon sprites, images) are fetched with the page's session cookies instead of
  `credentials: 'omit'`, so screens captured inside an authenticated app no longer
  404 their assets and render with full styling. Cross-origin/CDN assets are still
  fetched without credentials.
- **Capture bar appears without a refresh.** Starting a recording session now
  injects the content script into the active tab on demand, so the floating capture
  bar shows immediately even on tabs that were open before the extension loaded or
  updated. The content script self-guards against double-initialisation.
- **Capture size presets.** A new "Capture size" selector in the popup resizes the
  window to a desktop/laptop/tablet preset before capturing, so pages render at full
  width instead of triggering their mobile layout. The choice is remembered.
- **Version is now surfaced** in the popup header and tracked in this changelog.

## 1.0.0

- Initial release: connect to DemoStacker, capture single screens or a click-through
  session into a Replica Mode demo.
