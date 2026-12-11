#!/usr/bin/env node
/**
 * Vercel build entry point (vercel.json → buildCommand).
 *
 * - Community / self-hosted Vercel deploys (default): the static export plus the
 *   offline USB bundle, exactly as before (`npm run build:usb`).
 * - DemoStacker Cloud (`NEXT_PUBLIC_DEMOSTACKER_EDITION=cloud`): a server build,
 *   so the billing API routes (app/api/billing/*) are deployed. The USB bundle
 *   is still produced first (as Community Edition — it runs offline, with no
 *   billing API) and shipped as /usb-bundle.zip from public/.
 */
import { spawnSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'

function npmRun(script, env = {}) {
  const r = spawnSync(npm, ['run', script], {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  if (r.status !== 0) process.exit(r.status ?? 1)
}

const cloud = (process.env.NEXT_PUBLIC_DEMOSTACKER_EDITION || '').toLowerCase() === 'cloud'

if (!cloud) {
  npmRun('build:usb')
  process.exit(0)
}

// 1. Offline bundle from the Community Edition static export.
npmRun('build:usb', { NEXT_PUBLIC_DEMOSTACKER_EDITION: 'ce' })
const zip = path.join(root, 'out', 'usb-bundle.zip')
if (fs.existsSync(zip)) {
  fs.copyFileSync(zip, path.join(root, 'public', 'usb-bundle.zip'))
  console.log('vercel-build: copied out/usb-bundle.zip → public/usb-bundle.zip')
}
fs.rmSync(path.join(root, 'out'), { recursive: true, force: true })

// 2. Cloud server build (keeps app/api; `npm run build` runs the prebuild hook).
npmRun('build')
