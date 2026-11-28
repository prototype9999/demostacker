#!/usr/bin/env node
/**
 * Static export (`DEMOSTACKER_STATIC=1`) cannot include App Router API routes.
 * Park `app/api` during the static build, restore afterward.
 *
 * Usage:
 *   node scripts/prepare-static-build.mjs park
 *   node scripts/prepare-static-build.mjs restore
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const apiDir = path.join(root, 'app', 'api')
const parkDir = path.join(root, '.api-static-park')

const cmd = process.argv[2]
if (cmd === 'park') {
  if (!fs.existsSync(apiDir)) {
    console.log('prepare-static-build: no app/api to park')
    process.exit(0)
  }
  if (fs.existsSync(parkDir)) fs.rmSync(parkDir, { recursive: true, force: true })
  fs.renameSync(apiDir, parkDir)
  console.log('prepare-static-build: parked app/api → .api-static-park')
} else if (cmd === 'restore') {
  if (!fs.existsSync(parkDir)) {
    console.log('prepare-static-build: nothing to restore')
    process.exit(0)
  }
  if (fs.existsSync(apiDir)) fs.rmSync(apiDir, { recursive: true, force: true })
  fs.renameSync(parkDir, apiDir)
  console.log('prepare-static-build: restored app/api')
} else {
  console.error('Usage: prepare-static-build.mjs park|restore')
  process.exit(1)
}
