# Changelog — DemoStacker Replica extension

Versioning follows the `manifest.json` `version` field (the number the Chrome Web
Store ships). Bump it in **both** `manifest.json` and `package.json` with every
release, and add an entry here.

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
