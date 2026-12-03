#!/usr/bin/env node
/** Park API routes, run static export, always restore. */
import { spawnSync } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const prepare = path.join(root, 'scripts', 'prepare-static-build.mjs')
const copyPdf = path.join(root, 'scripts', 'copy-pdf-worker.mjs')
const buildHelp = path.join(root, 'scripts', 'build-help.mjs')

function run(args, env = {}) {
  return spawnSync(process.execPath, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: 'inherit',
  })
}

// `npx next build` bypasses npm's `prebuild` hook — run the same generators
// here so USB/Vercel static builds get content.generated.json + the PDF worker.
const prep = run([copyPdf])
if ((prep.status ?? 1) !== 0) process.exit(prep.status ?? 1)
const help = run([buildHelp])
if ((help.status ?? 1) !== 0) process.exit(help.status ?? 1)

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
