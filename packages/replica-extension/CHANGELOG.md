# Changelog — DemoStacker Replica extension

Versioning follows the `manifest.json` `version` field (the number the Chrome Web
Store ships). Bump it in **both** `manifest.json` and `package.json` with every
release, and add an entry here.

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
