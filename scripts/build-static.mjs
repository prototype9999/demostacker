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
