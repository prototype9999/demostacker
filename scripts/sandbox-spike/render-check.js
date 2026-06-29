// Render-path check — proves the SandboxFrame fix.
//
// Reproduces the prod bug: a captured screen served with `Content-Type: text/plain`
// (how Supabase effectively serves public-bucket HTML) shows as SOURCE in an iframe
// pointed straight at it. Then it loads the SAME bytes via the fix — fetch → Blob
// URL (`text/html`) — and asserts the iframe RENDERS the page and the runtime runs.
//
// Run:  NODE_PATH=/opt/node22/lib/node_modules node scripts/sandbox-spike/render-check.js

const http = require('http')
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const ROOT = path.resolve(__dirname, '../..')
const FIX = path.join(__dirname, 'fixtures')
const CHROMIUM = process.env.PLAYWRIGHT_CHROMIUM || '/opt/pw-browsers/chromium'

const serializerSrc = fs
  .readFileSync(path.join(ROOT, 'packages/replica-extension/src/capture/sandbox-serializer.js'), 'utf8')
  .replace(/^export \{[^}]*\}.*$/m, '')
const runtimeSrc = fs.readFileSync(path.join(ROOT, 'packages/replica-extension/src/capture/sandbox-runtime.js'), 'utf8')
const SANDBOX_RUNTIME = (function () {
  let value
  // eslint-disable-next-line no-eval
  eval(runtimeSrc.replace('export const SANDBOX_RUNTIME =', 'value ='))
  return value
})()

let childHtml = '<!doctype html><html><body>not ready</body></html>'

// Parent page mirroring SandboxFrame's fix: fetch the (text/plain-served) HTML and
// load it through a Blob URL typed text/html.
const PARENT = `<!doctype html><html><body>
<iframe id="f" sandbox="allow-scripts" style="width:800px;height:600px;border:0"></iframe>
<script>
  window.__events = [];
  window.addEventListener('message', function (e) { if (e.data && e.data.type) window.__events.push(e.data.type); });
  fetch('/child.html').then(function (r) { return r.text(); }).then(function (t) {
    document.getElementById('f').src = URL.createObjectURL(new Blob([t], { type: 'text/html' }));
  });
</script></body></html>`

function serve() {
  const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0]
    if (url === '/child.html') {
      // The bug condition: HTML bytes served as text/plain.
      res.writeHead(200, { 'Content-Type': 'text/plain' })
      return res.end(childHtml)
    }
    if (url === '/parent.html') {
      res.writeHead(200, { 'Content-Type': 'text/html' })
      return res.end(PARENT)
    }
    const name = decodeURIComponent(url.replace(/^\//, ''))
    fs.readFile(path.join(FIX, name), (err, data) => {
      if (err) { res.writeHead(404); return res.end('nf') }
      res.writeHead(200, { 'Content-Type': name.endsWith('.js') ? 'application/javascript' : 'text/html' })
      res.end(data)
    })
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port })))
}

async function main() {
  const s = await serve()
  const base = `http://127.0.0.1:${s.port}`
  const browser = await chromium.launch({ executablePath: CHROMIUM })
  const checks = []
  const assert = (name, ok, detail) => checks.push({ name, ok, detail: detail || '' })

  // Serialise the SPA grid into a self-contained clone (the "captured screen").
  const p = await browser.newPage()
  await p.goto(`${base}/spa-grid.html`, { waitUntil: 'networkidle' })
  await p.waitForFunction(() => document.querySelector('#grid table') != null, { timeout: 5000 })
  await p.evaluate(serializerSrc)
  const out = await p.evaluate(
    (rt) => window.__DS_serializeSandbox(document, { fetchAsset: window.__DS_defaultFetchAsset, runtimeScript: rt }),
    SANDBOX_RUNTIME,
  )
  childHtml = out.html
  await p.close()

  // Bug repro: iframe pointed straight at the text/plain URL shows SOURCE.
  const bug = await browser.newPage()
  await bug.setContent(`<iframe id="f" src="${base}/child.html" style="width:800px;height:600px"></iframe>`)
  await bug.waitForTimeout(300)
  const bugText = await bug.frameLocator('#f').locator('body').innerText().catch(() => '')
  const rendersAsSource = bugText.includes('<!DOCTYPE html') || bugText.includes('<html')
  assert('direct text/plain src shows source (bug reproduced)', rendersAsSource)
  const bugHasGrid = await bug.frameLocator('#f').locator('#grid table').count().catch(() => 0)
  assert('direct text/plain src does NOT render the grid', bugHasGrid === 0)
  await bug.close()

  // Fix: Blob-URL technique renders the page and runs the runtime.
  const fix = await browser.newPage()
  await fix.goto(`${base}/parent.html`, { waitUntil: 'load' })
  await fix.waitForFunction(() => window.__events.includes('sandbox:ready'), { timeout: 5000 }).catch(() => {})
  assert('blob-url renders + runtime runs (sandbox:ready)', await fix.evaluate(() => window.__events.includes('sandbox:ready')))
  const gridCount = await fix.frameLocator('#f').locator('#grid table').count().catch(() => 0)
  assert('blob-url renders the grid as a page', gridCount === 1, `grid tables=${gridCount}`)
  const cell = await fix.frameLocator('#f').locator('td.acct').first().textContent().catch(() => '')
  assert('rendered cell text is present', (cell || '').includes('Northwind Traders'), `got "${(cell || '').trim()}"`)
  await fix.close()

  await browser.close()
  s.server.close()

  console.log('\n=== Sandbox render-path check (text/plain → blob-url fix) ===\n')
  checks.forEach((c) => console.log(`  ${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok ? '' : `  — ${c.detail}`}`))
  const allPass = checks.every((c) => c.ok)
  console.log(`\n${allPass ? 'Render fix verified.' : 'Render check FAILED.'}\n`)
  process.exit(allPass ? 0 : 1)
}

main().catch((e) => { console.error(e); process.exit(2) })
