#!/usr/bin/env node
/**
 * package-usb.js
 * Run after `next build` to create a self-contained USB bundle.
 * Usage: node scripts/package-usb.js
 */

const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const OUT = path.join(ROOT, 'out')
const BUNDLE = path.join(ROOT, 'usb-bundle')
const DEMOHUB = path.join(BUNDLE, 'demohub')
const VIDEOS = path.join(DEMOHUB, 'videos')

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
fs.mkdirSync(DEMOHUB, { recursive: true })

// Copy static export
console.log('📦 Copying static export...')
copyDir(OUT, DEMOHUB)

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
title Strategy Demo Hub
echo Starting Strategy Demo Hub...
cd /d "%~dp0demohub"
start "" "http://localhost:3000"
npx --yes serve -l 3000 .
pause
`

const sh = `#!/bin/bash
cd "$(dirname "$0")/demohub"
echo "Starting Strategy Demo Hub..."
open "http://localhost:3000" 2>/dev/null || xdg-open "http://localhost:3000" 2>/dev/null
python3 -m http.server 3000
`

fs.writeFileSync(path.join(BUNDLE, 'start-windows.bat'), bat)
fs.writeFileSync(path.join(BUNDLE, 'start-mac.sh'), sh)
fs.chmodSync(path.join(BUNDLE, 'start-mac.sh'), 0o755)

// Write a USB README
const readme = `STRATEGY DEMO HUB — USB Bundle
================================

Requirements:
- Windows: Node.js installed (nodejs.org)
- Mac/Linux: Python 3 (usually pre-installed)

HOW TO LAUNCH:
--------------
Windows: Double-click start-windows.bat
Mac:     Double-click start-mac.sh (or run in Terminal)

The hub will open automatically in your default browser at http://localhost:3000

HOW TO UPDATE CONTENT:
----------------------
1. Open http://localhost:3000/admin in the browser
2. Edit topics and video URLs
3. Click "Download config.json"
4. Replace demohub/config.json with the downloaded file
5. Reload the hub

HOW TO USE OFFLINE VIDEOS:
---------------------------
1. Copy .mp4 files into the demohub/videos/ folder
2. In config.json, set the URL to: /videos/your-file.mp4
3. Reload the hub
`

fs.writeFileSync(path.join(BUNDLE, 'README.txt'), readme)

console.log(`
✅ USB bundle created at: usb-bundle/

Structure:
  usb-bundle/
  ├── demohub/          ← the app
  │   ├── config.json   ← edit to configure topics/videos
  │   └── videos/       ← drop .mp4 files here
  ├── start-windows.bat ← run on Windows
  ├── start-mac.sh      ← run on Mac/Linux
  └── README.txt

Next steps:
  1. Drop your .mp4 files into usb-bundle/demohub/videos/
  2. Update usb-bundle/demohub/config.json with your topics
  3. Copy the entire usb-bundle/ folder to your USB stick
`)
