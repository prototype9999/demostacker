// Generates a self-contained, paste-into-DevTools-console snippet from the SAME
// serialiser core + runtime the extension uses — so it never drifts. Paste the
// output on a real (authenticated) Sentinel / Mosaic page to capture a sandbox
// clone and download it, to verify the actual target serialises into editable HTML.
//
//   node scripts/sandbox-spike/build-snippet.js
//   → writes scripts/sandbox-spike/out/console-snippet.js

const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '../..')
const OUT = path.join(__dirname, 'out')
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

const snippet = `/* DemoStacker — Sandbox capture probe. Paste into the DevTools console on the
   page you want to test (while logged in). Downloads a self-contained .html clone.
   Cross-origin assets without permissive CORS are left as markers (the extension's
   background worker inlines those in production); same-origin styling/text inline
   fully, which is what this probe is checking. */
(async () => {
${serializerSrc.replace(/^if \(typeof window[\s\S]*?\n}\n/m, '')}
  const SANDBOX_RUNTIME = ${JSON.stringify(SANDBOX_RUNTIME)};
  const { html, bytes, stats } = await serializeSandbox(document, { fetchAsset: defaultFetchAsset, runtimeScript: SANDBOX_RUNTIME });
  const blob = new Blob([html], { type: 'text/html' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (document.title || 'sandbox').replace(/[^a-z0-9]+/gi, '-').slice(0, 48) + '.sandbox.html';
  document.body.appendChild(a); a.click(); a.remove();
  console.log('[sandbox] captured ' + Math.round(bytes / 1024) + 'KB  assets inlined=' + stats.inlined + ', skipped(too large)=' + stats.skippedLarge + ', failed(CORS/net)=' + stats.failed);
  console.log('[sandbox] open the download with the network OFFLINE and confirm the data is real editable text. skipped/failed assets are styling only — content survives regardless.');
})();
`

fs.writeFileSync(path.join(OUT, 'console-snippet.js'), snippet)
console.log('Wrote', path.relative(ROOT, path.join(OUT, 'console-snippet.js')), `(${Math.round(snippet.length / 1024)}KB)`)
