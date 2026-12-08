#!/usr/bin/env node
/** Park API routes, run static export, always restore. */
import { spawnSync } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const prepare = path.join(root, 'scripts', 'prepare-static-build.mjs')

function run(args, env = {}) {
  return spawnSync(process.execPath, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: 'inherit',
  })
}

// `npx next build` skips npm's prebuild hook, so run its steps here: the pdf.js
// worker copy and the Help Center compile (lib/help/content.generated.json is
// gitignored — without this a fresh checkout, e.g. on Vercel, fails to build).
for (const step of ['copy-pdf-worker.mjs', 'build-help.mjs']) {
  const r = run([path.join(root, 'scripts', step)])
  if (r.status !== 0) process.exit(r.status ?? 1)
}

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
