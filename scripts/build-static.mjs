#!/usr/bin/env node
/**
 * Park API routes, run static export, always restore.
 * Invokes `next build` directly (skips npm `prebuild`), so generate Help
 * Center content and copy the PDF worker here first.
 */
import { spawnSync } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const prepare = path.join(root, 'scripts', 'prepare-static-build.mjs')
const buildHelp = path.join(root, 'scripts', 'build-help.mjs')
const copyPdf = path.join(root, 'scripts', 'copy-pdf-worker.mjs')

function run(args, env = {}) {
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: 'inherit',
  })
  if ((result.status ?? 1) !== 0) {
    process.exit(result.status ?? 1)
  }
  return result
}

run([copyPdf])
run([buildHelp])
run([prepare, 'park'])
const build = spawnSync(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['next', 'build'],
  {
    cwd: root,
    env: { ...process.env, DEMOSTACKER_STATIC: '1' },
    stdio: 'inherit',
    shell: process.platform === 'win32',
  },
)
run([prepare, 'restore'])
process.exit(build.status ?? 1)
