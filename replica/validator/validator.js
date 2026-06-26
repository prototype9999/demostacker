// Replica Mode validator. Confirms exported screens are truly self-contained:
// renders each with Puppeteer and asserts zero external network requests and a
// size under the 15MB cap (Success Criteria 1 & 2 in the spec). Run after a
// capture/export session, or in CI.
//
//   node replica/validator/validator.js ./path/to/exported/screens/
//
// Puppeteer is an optional dev dependency — install it before running:
//   npm i -D puppeteer
//
// In environments with a preinstalled Chromium (e.g. CI images), set
//   PUPPETEER_EXECUTABLE_PATH=/path/to/chromium
// to skip the download.

const fs = require('fs')
const path = require('path')

const MAX_KB = 15360 // 15MB

async function validateScreens(dir) {
  let puppeteer
  try {
    puppeteer = require('puppeteer')
  } catch {
    console.error('Puppeteer is not installed. Run: npm i -D puppeteer')
    process.exit(2)
  }

  const launchOpts = { headless: 'new' }
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    launchOpts.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH
  }
  const browser = await puppeteer.launch(launchOpts)
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.html'))
  const results = []

  for (const file of files) {
    const filePath = path.resolve(dir, file)
    const page = await browser.newPage()
    const external = []

    page.on('request', (req) => {
      const url = req.url()
      if (!url.startsWith('data:') && !url.startsWith('file:') && !url.startsWith('blob:')) {
        external.push(url)
      }
    })

    await page.goto(`file://${filePath}`, { waitUntil: 'networkidle0' })
    await page.screenshot({ path: filePath.replace('.html', '-preview.png'), fullPage: true })

    const sizeKB = Math.round(fs.statSync(filePath).size / 1024)
    results.push({ screen: file, sizeKB, external, passed: external.length === 0 && sizeKB < MAX_KB })
    await page.close()
  }

  await browser.close()

  console.table(
    results.map((r) => ({
      screen: r.screen,
      size: `${r.sizeKB}KB`,
      external: r.external.length,
      passed: r.passed ? 'PASS' : 'FAIL',
    })),
  )

  if (results.some((r) => !r.passed)) process.exit(1)
  console.log('\nAll screens passed.')
}

validateScreens(process.argv[2] || './screens')
