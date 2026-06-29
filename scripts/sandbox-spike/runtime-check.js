// Sandbox runtime contract check — validates the postMessage protocol the editor
// and player depend on, end to end in a real browser:
//   1. applyEdits  — parent → runtime text override actually mutates the clone
//   2. click       — runtime → parent reports a selector that round-trips (the
//                    same selector, used in querySelector, resolves to the clicked
//                    element). This is what makes click-to-edit + linkmap nav work.
//
// Run:  NODE_PATH=/opt/node22/lib/node_modules node scripts/sandbox-spike/runtime-check.js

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
const runtimeSrc = fs.readFileSync(
  path.join(ROOT, 'packages/replica-extension/src/capture/sandbox-runtime.js'),
  'utf8',
)
const SANDBOX_RUNTIME = (function () {
  let value
  // eslint-disable-next-line no-eval
  eval(runtimeSrc.replace('export const SANDBOX_RUNTIME =', 'value ='))
  return value
})()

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
  const assert = (name, ok, detail) => { checks.push({ name, ok, detail: detail || '' }) }

  // 1. Serialise the SPA grid fixture into a self-contained clone.
  const page = await browser.newPage()
  await page.goto(`http://127.0.0.1:${fx.port}/spa-grid.html`, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => document.querySelector('#grid table') != null, { timeout: 5000 })
  await page.evaluate(serializerSrc)
  const out = await page.evaluate(
    (rt) => window.__DS_serializeSandbox(document, { fetchAsset: window.__DS_defaultFetchAsset, runtimeScript: rt }),
    SANDBOX_RUNTIME,
  )
  await page.close()
  const childPath = path.join(OUT, 'rt-child.out.html')
  fs.writeFileSync(childPath, out.html)

  // A parent page embedding the clone in an isolated iframe, recording messages.
  fs.writeFileSync(
    path.join(OUT, 'rt-parent.html'),
    `<!doctype html><html><body><iframe id="f" src="rt-child.out.html" sandbox="allow-scripts" style="width:800px;height:600px;border:0"></iframe>
<script>
  window.__events = [];
  window.addEventListener('message', function (e) { if (e.data && e.data.type) window.__events.push(e.data); });
  window.__applyEdits = function (edits) { document.getElementById('f').contentWindow.postMessage({ type: 'sandbox:applyEdits', edits: edits }, '*'); };
</script></body></html>`,
  )

  // 2. Load the parent and wait for the runtime to announce itself.
  const vp = await browser.newPage()
  await vp.goto(`file://${path.join(OUT, 'rt-parent.html')}`, { waitUntil: 'load' })
  await vp.waitForFunction(() => window.__events.some((m) => m.type === 'sandbox:ready'), { timeout: 5000 })
    .catch(() => {})
  assert('runtime ready', await vp.evaluate(() => window.__events.some((m) => m.type === 'sandbox:ready')))

  const frame = vp.frameLocator('#f')

  // 3. applyEdits mutates the clone.
  await vp.evaluate(() => window.__applyEdits({ 'td.acct': 'Acme Corporation' }))
  await vp.waitForTimeout(150)
  const editedText = await frame.locator('td.acct').first().textContent()
  assert('applyEdits mutates text', (editedText || '').trim() === 'Acme Corporation', `got "${(editedText || '').trim()}"`)

  // 4. A click round-trips: the reported selector resolves back to the clicked cell.
  await frame.getByText('Contoso Ltd').click()
  await vp.waitForTimeout(150)
  const click = await vp.evaluate(() => [...window.__events].reverse().find((m) => m.type === 'sandbox:click'))
  assert('click reports a selector', !!(click && click.selector), JSON.stringify(click || {}))
  if (click && click.selector) {
    const resolved = await frame.locator(click.selector).first().textContent().catch(() => null)
    assert('selector round-trips to clicked element', (resolved || '').includes('Contoso Ltd'), `selector=${click.selector} → "${(resolved || '').trim()}"`)
    assert('click carries editable text', !!click.text && typeof click.editable === 'boolean', JSON.stringify({ text: click.text, editable: click.editable }))

    // 5. annotate: a wired selector gets a visible outline in the clone (editor cue).
    await vp.evaluate((sel) => {
      document.getElementById('f').contentWindow.postMessage({ type: 'sandbox:annotate', interactions: [sel], edits: [] }, '*')
    }, click.selector)
    await vp.waitForTimeout(150)
    const outlineW = await frame.locator(click.selector).first().evaluate((el) => getComputedStyle(el).outlineWidth).catch(() => '0px')
    assert('sandbox:annotate outlines a wired element', outlineW !== '0px' && outlineW !== '', `outlineWidth=${outlineW}`)
  }

  await vp.close()
  await browser.close()
  fx.server.close()

  console.log('\n=== Sandbox runtime contract check ===\n')
  checks.forEach((c) => console.log(`  ${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok ? '' : `  — ${c.detail}`}`))
  const allPass = checks.every((c) => c.ok)
  console.log(`\n${allPass ? 'All runtime checks passed.' : 'Some runtime checks FAILED.'}\n`)
  process.exit(allPass ? 0 : 1)
}

main().catch((e) => { console.error(e); process.exit(2) })
