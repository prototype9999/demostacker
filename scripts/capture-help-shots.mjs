// Best-effort screenshot capture for the Help Center's media slots.
//
// Drives the app against a mock Supabase backend (recipe from
// .claude/skills/verify/SKILL.md) and writes PNGs into public/docs/<slug>/,
// where docs/help articles reference them. Missing shots are fine — articles
// render a styled placeholder until the file exists. Re-run
// `npm run build:help` after capturing so the slots flip from placeholder.
//
// Usage (manual, never part of the build):
//   1. npm i --no-save playwright-core        (browser is preinstalled)
//   2. echo 'NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9999' >  .env.local
//      echo 'NEXT_PUBLIC_SUPABASE_ANON_KEY=mock-anon-key'    >> .env.local
//   3. npm run dev                            (in another terminal)
//   4. node scripts/capture-help-shots.mjs
//   5. Kill the dev server and delete .env.local when done.

import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const APP_URL = process.env.APP_URL ?? 'http://localhost:3000'
const MOCK_PORT = 9999

const USER_ID = '11111111-1111-4111-8111-111111111111'
const USER_EMAIL = 'docs@demostacker.com'

// ---------------------------------------------------------------- mock supabase

const PROFILE = {
  role: 'admin',
  is_superadmin: false,
  disabled: false,
  full_name: 'Alex Docs',
  title: 'Sales Engineer',
  avatar: null,
  organizations: {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'DemoStacker Docs',
    features: { calculator: true, orgLibrary: true },
  },
}

const MEMBERS = [
  { id: USER_ID, full_name: 'Alex Docs', email: USER_EMAIL, role: 'admin', created_at: '2026-06-01T09:00:00Z', disabled: false },
  { id: '33333333-3333-4333-8333-333333333333', full_name: 'Jordan Reyes', email: 'jordan@demostacker.com', role: 'creator', created_at: '2026-06-08T09:00:00Z', disabled: false },
  { id: '44444444-4444-4444-8444-444444444444', full_name: 'Sam Okafor', email: 'sam@demostacker.com', role: 'viewer', created_at: '2026-06-15T09:00:00Z', disabled: false },
]

function startMockSupabase() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${MOCK_PORT}`)
    const wantsObject = (req.headers.accept ?? '').includes('pgrst.object')
    const send = (code, body) => {
      res.writeHead(code, {
        'content-type': 'application/json',
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': '*',
      })
      res.end(JSON.stringify(body))
    }
    if (req.method === 'OPTIONS') return send(200, {})
    if (url.pathname === '/auth/v1/user') {
      return send(200, { id: USER_ID, email: USER_EMAIL, aud: 'authenticated', role: 'authenticated', email_confirmed_at: '2026-06-01T09:00:00Z', created_at: '2026-06-01T09:00:00Z' })
    }
    if (url.pathname === '/rest/v1/profiles') return send(200, wantsObject ? PROFILE : [PROFILE])
    if (url.pathname === '/rest/v1/rpc/list_org_members') return send(200, MEMBERS)
    if (url.pathname.startsWith('/rest/v1/rpc/')) return send(200, [])
    if (url.pathname.startsWith('/rest/v1/')) return wantsObject ? send(406, { message: 'JSON object requested, multiple (or no) rows returned' }) : send(200, [])
    return send(200, {})
  })
  return new Promise((resolve) => server.listen(MOCK_PORT, '127.0.0.1', () => resolve(server)))
}

// ---------------------------------------------------------------- shots

// Viewport-sized captures (1440x900 @2x). `clip: full` switches to full-page.
const SHOTS = [
  { out: 'what-is-demostacker/hub-overview.png', url: '/hub/', settle: 3500 },
  { out: 'present-demo-hub/hub.png', url: '/hub/', settle: 3500 },
  { out: 'quick-start/new-demo.png', url: '/studio/record/', settle: 2500 },
  { out: 'create-standard-demo/new-demo.png', url: '/studio/record/', settle: 2500 },
  { out: 'library-shared-assets/library.png', url: '/studio/', settle: 2500 },
  { out: 'analytics-engagement/analytics.png', url: '/studio/analytics/', settle: 2500 },
  { out: 'org-admin-roles/org-admin.png', url: '/org-admin/?tab=members', settle: 2500 },
  { out: 'roi-calculator/calculator.png', url: '/calculator/', settle: 2500 },
]

async function main() {
  let chromium
  try {
    ;({ chromium } = await import('playwright-core'))
  } catch {
    console.error('capture-help-shots: playwright-core is not installed.\nRun: npm i --no-save playwright-core')
    process.exit(1)
  }

  // The dev server must be running against the mock (see usage header).
  try {
    await fetch(APP_URL, { redirect: 'manual' })
  } catch {
    console.error(`capture-help-shots: no dev server at ${APP_URL}.\nStart it with .env.local pointing at the mock backend (see the header of this script).`)
    process.exit(1)
  }

  const mock = await startMockSupabase()
  const executablePath = process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium'
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })

  // Seed the Supabase session + UI prefs before any page script runs.
  const nowSec = Math.floor(Date.now() / 1000)
  const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const fakeJwt = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: USER_ID, email: USER_EMAIL, role: 'authenticated', aud: 'authenticated', exp: nowSec + 60 * 60 * 24 })}.${b64url({ sig: 'mock' })}`
  const session = {
    access_token: fakeJwt,
    refresh_token: 'mock-refresh-token',
    token_type: 'bearer',
    expires_in: 60 * 60 * 24,
    expires_at: nowSec + 60 * 60 * 24,
    user: { id: USER_ID, email: USER_EMAIL, aud: 'authenticated', role: 'authenticated' },
  }
  await context.addInitScript(
    ({ sessionJson }) => {
      // Key is sb-<hostname first label>-auth-token → '127' for 127.0.0.1.
      localStorage.setItem('sb-127-auth-token', sessionJson)
      localStorage.setItem('demostacker_language', 'en')
      localStorage.setItem('demostacker_theme', 'light')
    },
    { sessionJson: JSON.stringify(session) },
  )

  const page = await context.newPage()
  let ok = 0
  for (const shot of SHOTS) {
    const dest = path.join(ROOT, 'public', 'docs', shot.out)
    try {
      await page.goto(APP_URL + shot.url, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {})
      await page.waitForTimeout(shot.settle ?? 2000)
      fs.mkdirSync(path.dirname(dest), { recursive: true })
      await page.screenshot({ path: dest, fullPage: false })
      console.log('captured', shot.out)
      ok++
    } catch (err) {
      console.warn('skipped ', shot.out, '—', err.message?.split('\n')[0])
    }
  }

  await browser.close()
  mock.close()
  console.log(`capture-help-shots: ${ok}/${SHOTS.length} captured → public/docs/`)
  console.log('Re-run `npm run build:help` so filled slots stop rendering as placeholders.')
}

main()
