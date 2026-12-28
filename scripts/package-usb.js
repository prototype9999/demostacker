#!/usr/bin/env node
/**
 * package-usb.js
 * Run after `next build` to create a self-contained USB bundle.
 * Usage: node scripts/package-usb.js
 *
 * Outputs:
 *   usb-bundle/   — directory version (copy to USB)
 *   out/usb-bundle.zip — zip served as /usb-bundle.zip in the app,
 *                        used by the admin "Download USB Bundle" button
 */

const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const OUT = path.join(ROOT, 'out')
const BUNDLE = path.join(ROOT, 'usb-bundle')
const DEMOSTACKER = path.join(BUNDLE, 'demostacker')
const VIDEOS = path.join(DEMOSTACKER, 'videos')

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true })
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name)
    const d = path.join(dest, entry.name)
    if (entry.isDirectory()) copyDir(s, d)
    else fs.copyFileSync(s, d)
  }
}

// Clean and recreate bundle dir
if (fs.existsSync(BUNDLE)) fs.rmSync(BUNDLE, { recursive: true })
fs.mkdirSync(DEMOSTACKER, { recursive: true })

// Remove any existing usb-bundle.zip from out/ so it doesn't get
// embedded inside the new bundle when we copy out/ into usb-bundle/demostacker/
const existingZip = path.join(OUT, 'usb-bundle.zip')
if (fs.existsSync(existingZip)) fs.rmSync(existingZip)

// Copy static export
console.log('📦 Copying static export...')
copyDir(OUT, DEMOSTACKER)

// Create videos folder with README
fs.mkdirSync(VIDEOS, { recursive: true })
fs.writeFileSync(
  path.join(VIDEOS, 'README.txt'),
  `DROP YOUR .MP4 VIDEO FILES HERE
==============================

Place your video files in this folder, then reference them in config.json
using the path: /videos/your-file.mp4

Example config.json entry:
{
  "id": "v1",
  "title": "My Demo Video",
  "url": "/videos/my-demo.mp4"
}
`
)

// Write startup scripts
const bat = `@echo off
title DemoStacker
echo Starting DemoStacker...
cd /d "%~dp0demostacker"
start "" "http://localhost:3000"
npx --yes serve -l 3000 .
pause
`

const sh = `#!/bin/bash
cd "$(dirname "$0")/demostacker"
echo "Starting DemoStacker..."
open "http://localhost:3000" 2>/dev/null || xdg-open "http://localhost:3000" 2>/dev/null
python3 -m http.server 3000
`

fs.writeFileSync(path.join(BUNDLE, 'start-windows.bat'), bat)
fs.writeFileSync(path.join(BUNDLE, 'start-mac.sh'), sh)
fs.chmodSync(path.join(BUNDLE, 'start-mac.sh'), 0o755)

// Write USB README (updated to reflect configure-in-app → download zip workflow)
const readme = `DEMOSTACKER — USB Bundle
========================

QUICK START (No install required):
------------------------------------
Open  offline.html  directly in Chrome, Edge, or Firefox.
No Node.js, no Python, no server needed — just double-click the file!
Note: YouTube videos still need an internet connection.
      For fully offline use, place .mp4 files in demostacker/videos/ and
      set video URLs to ./videos/your-file.mp4 in offline.html (edit the
      CONFIG block inside the file, or re-download from the admin panel).

BOOTH MODE BUNDLES:
-------------------
A bundle downloaded from a Booth Mode hub carries the full booth
experience: the landing screen (your headline and buttons) plus every
stack the buttons point at. offline.html shows the landing with a
Landing / stacks pill nav in the header. Web-link buttons work whenever
the machine happens to be online. The ROI Calculator is not in
offline.html — use the server-based launch below and it runs fully
offline there (only the email report needs internet).

SERVER-BASED LAUNCH (full app with admin panel):
-------------------------------------------------
Requirements:
- Windows: Node.js installed (nodejs.org)
- Mac/Linux: Python 3 (usually pre-installed)

HOW TO LAUNCH:
--------------
Windows: Double-click start-windows.bat
Mac:     Double-click start-mac.sh (or run in Terminal)

The hub will open automatically in your default browser at http://localhost:3000

HOW TO SET UP FOR AN EVENT:
----------------------------
1. Open the DemoStacker in your browser (online version or local dev server)
2. Go to /admin and configure your topics and video list
3. Switch to "Offline Mode" using the toggle
4. Click "Download USB Bundle" — your configuration is baked into the zip
5. Unzip the bundle
6. Copy your .mp4 video files into the demostacker/videos/ folder
7. Copy the entire unzipped folder to your USB stick
8. At the event, use the startup scripts above to launch

HOW TO USE OFFLINE VIDEOS:
---------------------------
1. Copy .mp4 files into the demostacker/videos/ folder
2. In config.json, set the URL to: /videos/your-file.mp4
3. Reload the hub

UPDATING AN EXISTING BUNDLE:
-----------------------------
To change topics/videos on an existing USB bundle without downloading again:
1. Open http://localhost:3000/admin in the browser while running from USB
2. Edit topics and video URLs
3. Click "Download config.json"
4. Replace demostacker/config.json with the downloaded file
5. Reload the hub
`

fs.writeFileSync(path.join(BUNDLE, 'README.txt'), readme)

// Copy offline.html into the bundle root (no-install option)
const offlineHtmlSrc = path.join(OUT, 'offline.html')
const offlineHtmlDst = path.join(BUNDLE, 'offline.html')
if (fs.existsSync(offlineHtmlSrc)) {
  fs.copyFileSync(offlineHtmlSrc, offlineHtmlDst)
  console.log('📄 Copied offline.html into USB bundle root')
  // The default content's sample images are relative to offline.html
  const samples = path.join(OUT, 'samples')
  if (fs.existsSync(samples)) copyDir(samples, path.join(BUNDLE, 'samples'))
} else {
  console.warn('⚠  public/offline.html not found — run `npm run build:html` first, or it will be absent from the bundle')
}

// ─────────────────────────────────────────────────────────────
// Create out/usb-bundle.zip so the admin panel can serve it
// at /usb-bundle.zip for the in-browser "Download USB Bundle"
// ─────────────────────────────────────────────────────────────
console.log('🗜️  Creating out/usb-bundle.zip...')

const JSZip = require('jszip')
const zip = new JSZip()

function addDirToZip(dirPath, zipPath) {
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name)
    const entryZipPath = zipPath ? `${zipPath}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      addDirToZip(fullPath, entryZipPath)
    } else {
      zip.file(entryZipPath, fs.readFileSync(fullPath))
    }
  }
}

addDirToZip(BUNDLE, '')

zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } })
  .then((buffer) => {
    const zipOut = path.join(OUT, 'usb-bundle.zip')
    fs.writeFileSync(zipOut, buffer)
    console.log(`   → Written to out/usb-bundle.zip (${(buffer.length / 1024 / 1024).toFixed(1)} MB)`)

    // Also write to public/ so the Next.js dev server can serve it at /usb-bundle.zip
    const pubZip = path.join(ROOT, 'public', 'usb-bundle.zip')
    fs.writeFileSync(pubZip, buffer)
    console.log(`   → Also written to public/usb-bundle.zip (for dev server)`)

    console.log(`
✅ USB bundle created at: usb-bundle/
✅ Zip asset created at:  out/usb-bundle.zip  (served as /usb-bundle.zip)

Directory structure:
  usb-bundle/
  ├── offline.html      ← open directly in any browser (no install!)
  ├── demostacker/          ← full app (requires Node.js or Python)
  │   ├── config.json   ← pre-configured topics/videos
  │   └── videos/       ← drop .mp4 files here
  ├── start-windows.bat ← run on Windows
  ├── start-mac.sh      ← run on Mac/Linux
  └── README.txt

Next steps for USB distribution:
  1. Configure topics/videos in the app admin (/admin)
  2. Toggle "Offline Mode" and click "Download USB Bundle" to get a zip with your config
  3. Unzip → add .mp4 files → copy to USB stick
`)
  })
  .catch((err) => {
    console.error('❌ Failed to create zip:', err.message)
    process.exit(1)
  })
