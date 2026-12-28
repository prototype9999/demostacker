// Screenshot capture for the Help Center's media slots.
//
// Drives the app against an in-memory Supabase stand-in populated with
// fictional "Acme" data (scripts/help-shots/) and writes PNGs into
// public/docs/<slug>/, where docs/help articles reference them. Missing shots
// render a styled placeholder. Fails if a page shows a banned brand name.
//
// Usage (manual, never part of the build; needs ffmpeg for the sample clip):
//   1. npm i --no-save playwright            (skip if it is preinstalled)
//   2. echo 'NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9999' >  .env.local
//      echo 'NEXT_PUBLIC_SUPABASE_ANON_KEY=mock-anon-key'    >> .env.local
//   3. npm run dev                            (in another terminal)
//   4. node scripts/capture-help-shots.mjs [filter]     e.g. "video-mix"
//      node scripts/capture-help-shots.mjs --samples    (public/samples only)
//   5. npm run build:help, then stop the dev server and delete .env.local.

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { SCREENS } from './help-shots/sample-app.mjs'
import { IDS, MOCK_PORT, USER_EMAIL, USER_ID, startMockBackend } from './help-shots/mock-backend.mjs'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const APP_URL = process.env.APP_URL ?? 'http://localhost:3000'
const BANNED = /\bstrategy\b|microstrategy|mosaic/i
const args = process.argv.slice(2)
const samplesOnly = args.includes('--samples')
const filter = args.find((a) => !a.startsWith('--'))

const button = (page, name) => page.getByRole('button', { name }).first()

// ---------------------------------------------------------------- shots

// Viewport-sized captures (1440x900 @2x). `act` runs after the page settles.
const SHOTS = [
  { out: 'what-is-demostacker/hub-overview.png', url: '/hub/' },
  { out: 'present-demo-hub/hub.png', url: '/hub/', act: (p) => button(p, 'Product demos').click() },
  { out: 'live-annotation/annotation.png', url: '/hub/', act: annotate },
  { out: 'quick-start/new-demo.png', url: '/studio/record/' },
  { out: 'create-standard-demo/new-demo.png', url: '/studio/record/' },
  { out: 'create-standard-demo/editor.png', url: `/studio/edit/?id=${IDS.standard}`, act: selectHotspot },
  { out: 'video-mix/timeline.png', url: `/studio/edit/?id=${IDS.video}` },
  { out: 'sandbox-mode/sandbox-editor.png', url: `/studio/edit/?id=${IDS.sandbox}` },
  { out: 'library-shared-assets/library.png', url: '/studio/demos/' },
  { out: 'content-hubs-stacks/hub-editor.png', url: `/studio/content/?hub=${IDS.collection}&screen=editor` },
  { out: 'certify-content/certified-tab.png', url: `/studio/content/?hub=${IDS.collection}&screen=editor`, act: openPicker },
  { out: 'sharing-permissions/share-dialog.png', url: `/studio/content/?hub=${IDS.collection}&screen=editor`, act: openShare },
  { out: 'analytics-engagement/analytics.png', url: '/studio/analytics/' },
  { out: 'org-admin-roles/org-admin.png', url: '/org-admin/?tab=members' },
  { out: 'roi-calculator/calculator.png', url: '/calculator/', act: calculatorResults },
  { out: 'find-your-way-around/studio-home.png', url: '/studio/' },
  { out: 'account-preferences/account.png', url: '/account/' },
  { out: 'capture-extension/panel.png', extension: true },
]

async function annotate(page) {
  await button(page, 'Product demos').click()
  await page.getByText('Live dashboard').first().click()
  await button(page, /^✏ Annotate/).click()
  await page.waitForTimeout(800)
  const box = await page.locator('canvas').first().boundingBox()
  const at = (x, y) => [box.x + box.width * x, box.y + box.height * y]
  const drag = async (from, to) => {
    await page.mouse.move(...at(...from))
    await page.mouse.down()
    await page.mouse.move(...at(...to), { steps: 12 })
    await page.mouse.up()
  }
  await page.getByTitle('Circle', { exact: true }).click()
  await drag([0.445, 0.155], [0.55, 0.255])
  await page.getByTitle('Arrow', { exact: true }).click()
  await drag([0.7, 0.42], [0.56, 0.24])
}

async function selectHotspot(page) {
  const box = await page.locator('img[src*="dashboard.png"]').last().boundingBox()
  await page.mouse.click(box.x + box.width * 0.07, box.y + box.height * 0.185)
}

async function openPicker(page) {
  await button(page, 'Content').click()
  await button(page, /Add content/).click()
  await page.getByText('Product demos').last().waitFor()
}

async function openShare(page) {
  await button(page, 'Save & share').click()
  await page.getByText('Leads & customers').click()
}

async function calculatorResults(page) {
  await button(page, /Next: Workload Details/).click()
  await button(page, /See My Results/).click()
}

// ---------------------------------------------------------------- media

function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core']) {
    try {
      return createRequire(import.meta.url)(id)
    } catch {}
  }
  console.error('capture-help-shots: playwright is not installed.\nRun: npm i --no-save playwright')
  process.exit(1)
}

/** Render the sample product screens to PNG and stitch a short silent clip. */
async function buildMedia(browser) {
  const media = new Map()
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'help-shots-'))
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  for (const [name, html] of Object.entries(SCREENS)) {
    await page.setContent(html)
    const body = await page.screenshot({ path: path.join(dir, `${name}.png`) })
    media.set(`${name}.png`, { type: 'image/png', body })
  }
  if (!samplesOnly) {
    // The page docked beside the extension panel, at the width it leaves free.
    const narrow = await browser.newPage({ viewport: { width: 1040, height: 900 }, deviceScaleFactor: 2 })
    await narrow.setContent(SCREENS.orders)
    media.set('orders-narrow.png', { type: 'image/png', body: await narrow.screenshot() })
    await narrow.close()
  }
  await page.close()
  if (!samplesOnly) {
    const clip = path.join(dir, 'tour.webm')
    const inputs = ['dashboard', 'orders', 'customers'].flatMap((n) => ['-loop', '1', '-t', '4', '-i', path.join(dir, `${n}.png`)])
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...inputs, '-filter_complex', '[0][1][2]concat=n=3:v=1,fps=12,format=yuv420p', '-c:v', 'libvpx', '-b:v', '1500k', '-g', '6', clip])
    media.set('tour.webm', { type: 'video/webm', body: fs.readFileSync(clip) })
  }
  fs.rmSync(dir, { recursive: true, force: true })
  return media
}

// ---------------------------------------------------------------- sessions

async function newAppPage(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
  const exp = Math.floor(Date.now() / 1000) + 86400
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const user = { id: USER_ID, email: USER_EMAIL, aud: 'authenticated', role: 'authenticated' }
  const session = {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER_ID, email: USER_EMAIL, role: 'authenticated', aud: 'authenticated', exp })}.${b64({ sig: 'mock' })}`,
    refresh_token: 'mock-refresh-token', token_type: 'bearer', expires_in: 86400, expires_at: exp, user,
  }
  await context.addInitScript((json) => {
    // Key is sb-<hostname first label>-auth-token → '127' for 127.0.0.1.
    localStorage.setItem('sb-127-auth-token', json)
    localStorage.setItem('demostacker_language', 'en')
    localStorage.setItem('demostacker_theme', 'light')
  }, JSON.stringify(session))
  // The dev-server badge must never end up in a shot.
  const page = await context.newPage()
  page.on('load', () => page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {}))
  return page
}

/** The real extension panel UI, on a stubbed chrome API, docked beside a sample page. */
async function openExtensionPanel(browser) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
  const ext = path.join(ROOT, 'packages', 'replica-extension')
  const version = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8')).version
  await page.addInitScript(({ version, email, now }) => {
    const state = {
      accessToken: 'mock', supabaseUrl: 'http://127.0.0.1', activeDemoId: 'demo', activeDemoType: 'standard', recording: true,
      user: { email, demoTitle: 'Acme Ops product tour' },
      sessionScreens: ['Dashboard', 'Orders', 'Customers'].map((label, i) => ({ label, capturedAt: now - (3 - i) * 25000 })),
    }
    const noop = () => {}
    const event = { addListener: noop }
    window.chrome = {
      runtime: { getManifest: () => ({ version }), id: 'mock', sendMessage: noop, onMessage: event, connect: () => ({ onDisconnect: event }) },
      storage: { local: { get: (_k, cb) => (cb ? cb(state) : Promise.resolve(state)), set: async () => {}, remove: async () => {} }, onChanged: event },
      tabs: { query: async () => [], create: noop, sendMessage: noop, onActivated: event, onUpdated: event },
      scripting: { executeScript: async () => {} },
    }
  }, { version, email: USER_EMAIL, now: Date.now() })
  const host = path.join(ext, 'panel', '.help-shot.html')
  fs.writeFileSync(host, `<body style="margin:0;display:flex;height:900px;background:#f6f8fb;overflow:hidden">
<img src="http://127.0.0.1:${MOCK_PORT}/media/orders-narrow.png" style="width:1040px;height:900px">
<iframe src="panel.html" style="width:400px;border:0;border-left:1px solid #d5dbe3;background:#fff"></iframe></body>`)
  try {
    await page.goto(pathToFileURL(host).href)
    await page.waitForTimeout(1500)
  } finally {
    fs.rmSync(host)
  }
  return page
}

// ---------------------------------------------------------------- main

async function main() {
  const { chromium } = loadPlaywright()
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
  const media = await buildMedia(browser)

  if (samplesOnly) {
    const dir = path.join(ROOT, 'public', 'samples')
    fs.mkdirSync(dir, { recursive: true })
    for (const [name, { body }] of media) fs.writeFileSync(path.join(dir, name), body)
    await browser.close()
    console.log(`capture-help-shots: ${media.size} sample images → public/samples/`)
    return
  }

  try {
    await fetch(APP_URL, { redirect: 'manual' })
  } catch {
    console.error(`capture-help-shots: no dev server at ${APP_URL} (see the header of this script).`)
    process.exit(1)
  }

  const mock = await startMockBackend(media)
  const shots = SHOTS.filter((s) => !filter || s.out.includes(filter))
  let ok = 0
  const capture = async (shot) => {
    const dest = path.join(ROOT, 'public', 'docs', shot.out)
    let page
    try {
      if (shot.extension) page = await openExtensionPanel(browser)
      else {
        page = await newAppPage(browser)
        await page.goto(APP_URL + shot.url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {})
        await page.waitForTimeout(2500)
        if (shot.act) {
          await shot.act(page)
          await page.waitForTimeout(1200)
        }
      }
      const texts = await Promise.all(page.frames().map((f) => f.evaluate(() => document.body?.innerText ?? '').catch(() => '')))
      const hit = texts.join('\n').match(BANNED)
      if (hit) throw new Error(`page shows banned brand name "${hit[0]}"`)
      fs.mkdirSync(path.dirname(dest), { recursive: true })
      await page.screenshot({ path: dest })
      console.log('captured', shot.out)
      ok++
    } catch (err) {
      console.warn('FAILED  ', shot.out, '—', err.message?.split('\n').slice(0, 3).join(' '))
    } finally {
      await page?.close()
    }
  }
  const queue = [...shots]
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length) await capture(queue.shift())
  }))
  await browser.close()
  mock.close()
  console.log(`capture-help-shots: ${ok}/${shots.length} captured → public/docs/. Now run \`npm run build:help\`.`)
  if (ok < shots.length) process.exitCode = 1
}

main()
