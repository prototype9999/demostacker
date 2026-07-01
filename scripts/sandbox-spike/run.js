// Sandbox Mode capture spike — automated, offline-render proof.
//
// Runs the DOM serialiser against representative fixtures, then re-opens each
// produced HTML file with the network HARD-BLOCKED and asserts:
//   1. zero external requests (truly self-contained)         — old replica bar
//   2. the injected runtime executed (proves CSP-strip works) — sends 'ready'
//   3. editable text survived (the actual value of Sandbox Mode)
//
// It also demonstrates the known failure mode (canvas-drawn data) empirically.
//
// Run:  NODE_PATH=/opt/node22/lib/node_modules node scripts/sandbox-spike/run.js
//
// Requires the preinstalled Chromium (PLAYWRIGHT path) — no browser download.

const http = require('http')
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const ROOT = path.resolve(__dirname, '../..')
const FIX = path.join(__dirname, 'fixtures')
const OUT = path.join(__dirname, 'out')
const CHROMIUM = process.env.PLAYWRIGHT_CHROMIUM || '/opt/pw-browsers/chromium'

fs.mkdirSync(OUT, { recursive: true })

// ── load the serialiser core + runtime (the same files the extension will use) ──
const serializerSrc = fs
  .readFileSync(path.join(ROOT, 'packages/replica-extension/src/capture/sandbox-serializer.js'), 'utf8')
  // Strip the ES-module export so the source can be injected into a plain page.
  .replace(/^export \{[^}]*\}.*$/m, '')

const runtimeSrc = fs.readFileSync(
  path.join(ROOT, 'packages/replica-extension/src/capture/sandbox-runtime.js'),
  'utf8',
)
// Extract the runtime string by evaluating the module's single assignment.
const SANDBOX_RUNTIME = (function () {
  let value
  const code = runtimeSrc.replace('export const SANDBOX_RUNTIME =', 'value =')
  // eslint-disable-next-line no-eval
  eval(code)
  return value
})()

// ── tiny binary assets for the cross-origin fixture ──
const PNG_1x1_ORANGE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
const DUMMY_WOFF2 = Buffer.from('d09GMgABAAAAAAAQAAoAAAAAACAAAA==', 'base64') // not a real font; only needs to inline without a network hit
const ASSET_CSS = `
@font-face { font-family: 'Acme'; src: url('font.woff2') format('woff2'); }
body { font-family: 'Acme', system-ui, sans-serif; margin: 24px; color: #14213D; }
.branded { color: #FA660F; }
.lead { font-size: 16px; }
.hero { width: 220px; height: 90px; background: url('bg.png') no-repeat center/cover; border: 1px solid #ddd; margin: 12px 0; }
`

// ── asset server (ORIGIN B): serves cross-origin CSS/font/image with CORS open ──
function startAssetServer() {
  const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0]
    const send = (type, body) => {
      res.writeHead(200, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*' })
      res.end(body)
    }
    if (url === '/style.css') return send('text/css', ASSET_CSS)
    if (url === '/font.woff2') return send('font/woff2', DUMMY_WOFF2)
    if (url === '/bg.png' || url === '/logo.png') return send('image/png', PNG_1x1_ORANGE)
    res.writeHead(404)
    res.end('not found')
  })
  return listen(server)
}

// ── fixtures server (ORIGIN A): serves the .html fixtures + the repo's real page ──
function startFixturesServer(assetOrigin) {
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(req.url.split('?')[0].replace(/^\//, ''))
    let file
    if (name === 'mosaic_calculator.html') file = path.join(ROOT, 'mosaic_calculator.html')
    else file = path.join(FIX, name)
    if (!file.startsWith(FIX) && !file.endsWith('mosaic_calculator.html')) {
      res.writeHead(403)
      return res.end('forbidden')
    }
    fs.readFile(file, 'utf8', (err, data) => {
      if (err) {
        res.writeHead(404)
        return res.end('not found')
      }
      if (file.endsWith('.js')) {
        // Same-origin bundle — served with a JS MIME so a strict `script-src 'self'`
        // CSP executes it (mirrors a real SPA loading its bundle).
        res.writeHead(200, { 'Content-Type': 'application/javascript' })
        return res.end(data)
      }
      const body = data.replace(/__ASSET_ORIGIN__/g, assetOrigin)
      res.writeHead(200, { 'Content-Type': 'text/html' })
      res.end(body)
    })
  })
  return listen(server)
}

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      resolve({ server, origin: `http://127.0.0.1:${port}` })
    })
  })
}

// What we expect to find (or NOT find) in each offline-rendered clone.
const CASES = [
  {
    file: 'spa-grid.html',
    waitFor: () => document.querySelector('#grid table') != null,
    mustContain: ['Northwind Traders', '$420,000', 'Negotiation'],
    note: 'SPA-injected grid → rendered DOM captured',
  },
  {
    file: 'canvas-chart.html',
    mustContain: ['Quarterly Revenue'],
    mustNotContain: ['Q1 $4.2M'], // lives only on <canvas>; expected to be lost
    expectWarning: 'canvas', // the serialiser should flag the un-clonable canvas
    note: 'canvas chart → KNOWN caveat: chart data not recoverable (+ user warning)',
  },
  {
    file: 'external-assets.html',
    mustContain: ['Acme Analytics', 'Personalise this text'],
    expectNoWarning: true,
    note: 'cross-origin CSS + @font-face + bg + <img> inlined',
  },
  {
    file: 'preload-bundles.html',
    mustContain: ['Strategy Library', 'Quarterly Revenue Dossier'],
    expectNoWarning: true,
    note: 'preload/modulepreload/prefetch <link>s stripped → no 404 bundle refetch',
  },
  {
    file: 'mosaic_calculator.html',
    mustContain: ['Strategy'],
    note: 'real-world Strategy marketing page (external font + jspdf script)',
  },
]

async function main() {
  const assets = await startAssetServer()
  const fixtures = await startFixturesServer(assets.origin)
  const browser = await chromium.launch({ executablePath: CHROMIUM })
  const results = []

  for (const c of CASES) {
    const r = { file: c.file, note: c.note }
    try {
      // 1. Render the fixture live, let its own JS paint.
      const page = await browser.newPage()
      await page.goto(`${fixtures.origin}/${c.file}`, { waitUntil: 'networkidle' })
      if (c.waitFor) await page.waitForFunction(c.waitFor, { timeout: 5000 }).catch(() => {})
      await page.waitForTimeout(200)

      // 2. Serialise in-page using the real serialiser + runtime. We inject via
      //    page.evaluate (CDP, bypasses page CSP) rather than addScriptTag —
      //    matching how the extension's isolated-world content script is exempt
      //    from the captured page's Content-Security-Policy.
      await page.evaluate(serializerSrc)
      const out = await page.evaluate(
        (runtime) =>
          window.__DS_serializeSandbox(document, {
            fetchAsset: window.__DS_defaultFetchAsset,
            runtimeScript: runtime,
          }),
        SANDBOX_RUNTIME,
      )
      await page.close()
      const outPath = path.join(OUT, c.file.replace(/\.html$/, '.out.html'))
      fs.writeFileSync(outPath, out.html)
      r.sizeKB = Math.round(out.bytes / 1024)
      r.warnings = Array.isArray(out.warnings) ? out.warnings : []

      // 3. Re-open OFFLINE — abort every non-inlined request and record it.
      const external = []
      const vp = await browser.newPage()
      await vp.addInitScript(() => {
        window.__msgs = []
        window.addEventListener('message', (e) => {
          if (e.data && e.data.type) window.__msgs.push(e.data.type)
        })
      })
      await vp.route('**', (route) => {
        const u = route.request().url()
        if (u.startsWith('data:') || u.startsWith('file:') || u.startsWith('blob:')) route.continue()
        else {
          external.push(u)
          route.abort()
        }
      })
      await vp.goto(`file://${outPath}`, { waitUntil: 'load' })
      await vp.waitForTimeout(200)

      const text = await vp.evaluate(() => document.body.innerText)
      const msgs = await vp.evaluate(() => window.__msgs)
      const scriptCount = await vp.evaluate(() => document.querySelectorAll('script').length)
      const logoInlined = await vp.evaluate(() => {
        const i = document.querySelector('#logo')
        return i ? (i.getAttribute('src') || '').startsWith('data:') : null
      })
      await vp.screenshot({ path: outPath.replace(/\.html$/, '.png') }).catch(() => {})
      await vp.close()

      r.external = external.length
      r.runtimeRan = msgs.includes('sandbox:ready')
      r.onlyOurScript = scriptCount === 1
      r.logoInlined = logoInlined
      r.textOk = (c.mustContain || []).every((s) => text.includes(s))
      r.missing = (c.mustContain || []).filter((s) => !text.includes(s))
      r.caveatOk = (c.mustNotContain || []).every((s) => !text.includes(s))
      // Capture-warning expectations: a case can require a warning to mention a term
      // (e.g. 'canvas') or require a clean, warning-free capture.
      r.warnOk =
        (!c.expectWarning || r.warnings.some((w) => w.toLowerCase().includes(c.expectWarning))) &&
        (!c.expectNoWarning || r.warnings.length === 0)
      r.pass =
        external.length === 0 &&
        r.runtimeRan &&
        r.onlyOurScript &&
        r.textOk &&
        r.caveatOk &&
        r.warnOk &&
        (logoInlined === null || logoInlined === true)
    } catch (e) {
      r.error = e.message
      r.pass = false
    }
    results.push(r)
  }

  await browser.close()
  assets.server.close()
  fixtures.server.close()

  console.log('\n=== Sandbox capture spike — offline render results ===\n')
  console.table(
    results.map((r) => ({
      fixture: r.file,
      size: r.sizeKB != null ? `${r.sizeKB}KB` : '—',
      'ext reqs': r.external != null ? r.external : '—',
      'runtime ran': r.runtimeRan ? 'yes' : 'no',
      'text editable': r.textOk ? 'yes' : `MISSING ${(r.missing || []).join(',')}`,
      warnings: r.warnings != null ? r.warnings.length : '—',
      result: r.error ? `ERROR` : r.pass ? 'PASS' : 'FAIL',
    })),
  )
  results.forEach((r) => {
    console.log(`\n• ${r.file} — ${r.note}`)
    if (r.error) console.log(`    error: ${r.error}`)
    else
      console.log(
        `    self-contained=${r.external === 0}  runtimeRan=${r.runtimeRan}  onlyOurScript=${r.onlyOurScript}` +
          (r.caveatOk === false ? '  (caveat string unexpectedly present)' : '') +
          (r.logoInlined != null ? `  logoInlined=${r.logoInlined}` : ''),
      )
  })
  console.log(`\nArtifacts (HTML + screenshots) written to: ${path.relative(ROOT, OUT)}/\n`)

  process.exit(results.every((r) => r.pass) ? 0 : 1)
}

main().catch((e) => {
  console.error(e)
  process.exit(2)
})
