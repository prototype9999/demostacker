// CSSOM-recovery check — proves the CSS-in-JS (insertRule) fix.
//
// Reproduces the Sentinel bug: an inline SVG icon (no width/height) sized by a rule
// injected via `sheet.insertRule` into an EMPTY <style>. A naive clone copies the
// empty textContent and loses the rule, so the icon renders at the ~300px SVG
// default. This asserts the serializer recovers the rule from `sheet.cssRules` and
// the offline clone renders the icon at its real (small) size.
//
// Run:  NODE_PATH=/opt/node22/lib/node_modules node scripts/sandbox-spike/cssom-check.js

const http = require('http')
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const ROOT = path.resolve(__dirname, '../..')
const FIX = path.join(__dirname, 'fixtures')
const OUT = path.join(__dirname, 'out')
const CHROMIUM = process.env.PLAYWRIGHT_CHROMIUM || '/opt/pw-browsers/chromium'
fs.mkdirSync(OUT, { recursive: true })

const serializerSrc = fs
  .readFileSync(path.join(ROOT, 'packages/replica-extension/src/capture/sandbox-serializer.js'), 'utf8')
  .replace(/^export \{[^}]*\}.*$/m, '')

function serveFixtures() {
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(req.url.split('?')[0].replace(/^\//, ''))
    fs.readFile(path.join(FIX, name), (err, data) => {
      if (err) { res.writeHead(404); return res.end('nf') }
      res.writeHead(200, { 'Content-Type': name.endsWith('.js') ? 'application/javascript' : 'text/html' })
      res.end(data)
    })
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port })))
}

async function main() {
  const fx = await serveFixtures()
  const browser = await chromium.launch({ executablePath: CHROMIUM })
  const checks = []
  const assert = (name, ok, detail) => checks.push({ name, ok, detail: detail || '' })

  const page = await browser.newPage()
  await page.goto(`http://127.0.0.1:${fx.port}/cssinjs-icon.html`, { waitUntil: 'networkidle' })
  // Sanity: the live icon is small (sized by the injected rule).
  const liveW = await page.evaluate(() => Math.round(document.getElementById('chev').getBoundingClientRect().width))
  assert('live icon is CSS-sized (~18px)', liveW > 0 && liveW <= 40, `liveW=${liveW}`)

  await page.evaluate(serializerSrc)
  const out = await page.evaluate(() =>
    window.__DS_serializeSandbox(document, { fetchAsset: window.__DS_defaultFetchAsset, runtimeScript: '' }),
  )
  await page.close()
  const outPath = path.join(OUT, 'cssinjs-icon.out.html')
  fs.writeFileSync(outPath, out.html)

  // The recovered rule must be present in the serialized HTML (not an empty <style>).
  assert('recovered insertRule CSS is in the clone', /\.ico\s*\{[^}]*width:\s*18px/i.test(out.html))

  // Render the clone OFFLINE and confirm the icon is still small (not the 300px default).
  const vp = await browser.newPage()
  await vp.route('**', (route) => {
    const u = route.request().url()
    if (u.startsWith('data:') || u.startsWith('file:') || u.startsWith('blob:')) route.continue()
    else route.abort()
  })
  await vp.goto(`file://${outPath}`, { waitUntil: 'load' })
  await vp.waitForTimeout(150)
  const cloneW = await vp.evaluate(() => Math.round(document.getElementById('chev').getBoundingClientRect().width))
  assert('cloned icon stays sized (not ~300px default)', cloneW > 0 && cloneW <= 40, `cloneW=${cloneW}`)
  await vp.close()

  await browser.close()
  fx.server.close()

  console.log('\n=== Sandbox CSSOM-recovery check (insertRule / emotion fix) ===\n')
  checks.forEach((c) => console.log(`  ${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok ? '' : `  — ${c.detail}`}`))
  const allPass = checks.every((c) => c.ok)
  console.log(`\n${allPass ? 'CSSOM-recovery fix verified.' : 'CSSOM check FAILED.'}\n`)
  process.exit(allPass ? 0 : 1)
}

main().catch((e) => { console.error(e); process.exit(2) })
