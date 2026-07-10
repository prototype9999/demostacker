// Stage the pdf.js worker as a static asset. Webpack cannot parse the
// worker bundle, so it is served from /public and loaded by URL at runtime
// (see lib/studio/pdf-cover.ts). Runs via the predev/prebuild hooks.
import { copyFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const src = require.resolve('pdfjs-dist/legacy/build/pdf.worker.min.mjs')
mkdirSync('public', { recursive: true })
copyFileSync(src, 'public/pdf.worker.min.mjs')
