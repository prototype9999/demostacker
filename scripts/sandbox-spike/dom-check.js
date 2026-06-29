// Unit check for lib/studio/sandbox-dom.ts — bundles the real module and exercises
// cssPath (round-trip), delete, blur, and the cue stylesheet in a real browser DOM.
//
// Run:  NODE_PATH=/opt/node22/lib/node_modules node scripts/sandbox-spike/dom-check.js

const { execSync } = require('child_process')
const path = require('path')
const { chromium } = require('playwright')

const ROOT = path.resolve(__dirname, '../..')
const CHROMIUM = process.env.PLAYWRIGHT_CHROMIUM || '/opt/pw-browsers/chromium'

// Bundle the real TS module to an IIFE exposing window.SBX.
const bundle = execSync(
  `npx --yes esbuild@0.21.5 ${path.join(ROOT, 'lib/studio/sandbox-dom.ts')} --bundle --format=iife --global-name=SBX`,
  { encoding: 'utf8' },
)

const SAMPLE = `<!DOCTYPE html><html><head><title>t</title></head><body>
  <header><h1>Title</h1></header>
  <table id="grid"><tbody>
    <tr><td class="acct">Northwind</td><td>A</td></tr>
    <tr><td class="acct">Contoso</td><td>B</td></tr>
  </tbody></table>
  <aside class="secret">SSN 123-45-6789</aside>
</body></html>`

async function main() {
  const browser = await chromium.launch({ executablePath: CHROMIUM })
  const page = await browser.newPage()
  await page.setContent('<div id="root"></div>')
  await page.addScriptTag({ content: bundle })

  const checks = await page.evaluate((sample) => {
    const SBX = window.SBX
    const out = []
    const ok = (name, cond, detail) => out.push({ name, ok: !!cond, detail: detail || '' })

    // cssPath round-trips: selector resolves back to the same element.
    const doc = SBX.parseHtml(sample)
    const cell = doc.querySelectorAll('td.acct')[1] // "Contoso"
    const sel = SBX.cssPath(cell)
    ok('cssPath round-trips', doc.querySelector(sel) === cell, sel)

    // delete removes the element from the serialized HTML.
    const d2 = SBX.parseHtml(sample)
    const aside = SBX.cssPath(d2.querySelector('aside.secret'))
    SBX.applyDelete(d2, aside)
    const afterDelete = SBX.serializeDoc(d2)
    ok('delete strips element from HTML', !/SSN 123-45-6789/.test(afterDelete))

    // blur tags the element + adds the baked rule; blurredSelectors finds it; unblur removes it.
    const d3 = SBX.parseHtml(sample)
    const gridSel = SBX.cssPath(d3.querySelector('#grid'))
    SBX.applyBlur(d3, gridSel, true)
    const blurredHtml = SBX.serializeDoc(d3)
    ok('blur adds data-sbx-blur + style', /data-sbx-blur/.test(blurredHtml) && /filter:blur/.test(blurredHtml))
    ok('blurredSelectors finds the blurred element', SBX.blurredSelectors(d3).length === 1)
    SBX.applyBlur(d3, gridSel, false)
    ok('unblur removes the tag', SBX.blurredSelectors(d3).length === 0)

    // parentSelector walks up.
    const parent = SBX.parentSelector(doc, sel)
    ok('parentSelector returns an ancestor', !!parent && doc.querySelector(parent) === cell.parentElement, String(parent))

    // cue stylesheet: outline + hover tooltip carrying the target label.
    const cue = SBX.buildCueStyle({ wired: [{ selector: '#grid', label: 'Details' }], edited: ['h1'], selection: 'aside' })
    ok('cue outlines wired + carries tooltip label', /#grid\{outline:2px solid #FA7A05/.test(cue) && /content:"↗ Details"/.test(cue))
    ok('cue dashes edited + outlines selection', /h1\{outline:1px dashed/.test(cue) && /aside\{outline:2px solid #2563eb/.test(cue))

    return out
  }, SAMPLE)

  await browser.close()

  console.log('\n=== sandbox-dom unit check ===\n')
  checks.forEach((c) => console.log(`  ${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok ? '' : `  — ${c.detail}`}`))
  const allPass = checks.every((c) => c.ok)
  console.log(`\n${allPass ? 'sandbox-dom verified.' : 'sandbox-dom FAILED.'}\n`)
  process.exit(allPass ? 0 : 1)
}

main().catch((e) => { console.error(e); process.exit(2) })
