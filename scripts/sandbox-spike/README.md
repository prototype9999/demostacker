# Sandbox Mode — capture spike

This is a **de-risking spike**, not the feature. Its only job is to answer the
question that killed the previous HTML-capture attempt before we build six
components on top of it:

> When we clone a fully-rendered page, strip its scripts, and inline its assets,
> do we get a self-contained HTML file that **renders offline** and whose content
> is **real, editable text** — or an empty shell?

## What it tests

`run.js` renders each fixture live, runs the real serialiser
(`packages/replica-extension/src/capture/sandbox-serializer.js`) + runtime
(`sandbox-runtime.js`) against it, writes the produced HTML, then **re-opens that
file with the network hard-blocked** and asserts:

1. **zero external requests** — truly self-contained (same bar the retired
   `replica/validator` used)
2. **the injected runtime executed** — proves the CSP `<meta>` strip works (a
   carried-over `script-src` policy would silently kill click-to-edit/nav/analytics)
3. **editable text survived** — the actual value proposition

Run it:

```bash
NODE_PATH=/opt/node22/lib/node_modules node scripts/sandbox-spike/run.js
```

Artifacts (self-contained HTML + offline screenshots) land in `out/` (gitignored).

## Fixtures and why each exists

| Fixture                  | Proves |
|--------------------------|--------|
| `spa-grid.html`          | A grid hydrated by an **external SPA bundle** under a strict `script-src 'self'` CSP is captured from the *rendered* DOM — rows survive offline as editable text. |
| `external-assets.html`   | Cross-origin stylesheet + `@font-face` + background image + `<img>` all inline to `data:` URIs; zero external requests offline. |
| `mosaic_calculator.html` | A **real Strategy page** (repo root) — external Google font, jspdf `<script>`. Renders offline with branding, fonts, and stat values intact. |
| `canvas-chart.html`      | **The known failure mode.** Chart values painted to `<canvas>` are gone once scripts are stripped — the canvas is blank, the labels unrecoverable. |

## Findings (2026-06-28)

All four fixtures pass. Concretely:

- ✅ **SPA-rendered grids and tables serialise into editable HTML** — the exact
  Sentinel-shaped case. This is the green light the previous attempt never got.
- ✅ **Cross-origin CSS/fonts/images inline cleanly**; offline render makes zero
  network requests.
- ✅ **A real Strategy page reproduces faithfully offline** (`out/mosaic_calculator.out.png`).
- ✅ **CSP meta strip works** — the runtime executes inside a clone whose source
  page forbade inline scripts.

**Two caveats to design around (both expected, both fall back to Standard Mode):**

1. **`<canvas>`/WebGL content is lost.** A frozen clone shows a blank canvas. Any
   panel a target renders to canvas (some charts/visuals) will be empty and is not
   editable. Confirm per target whether data viz is SVG/HTML (survives) or canvas.
2. **JS-driven entrance animations can freeze mid-reveal.** On the Mosaic page one
   stat captured at low opacity because a count-up/fade animation never ran. A
   later mitigation: neutralise `opacity:0`/transform start-states (or settle
   animations) before capture.

## Real-target validation (2026-06-29)

Probe run on the actual authenticated Strategy app:

- ✅ **Sentinel** (`studio.strategy.com/MosaicSentinel`) — captured in seconds. The
  1.4MB clone renders offline with **zero external requests**; the full usage grid
  (model names, owners, sources) comes back as real editable text. This is the
  primary target, confirmed end-to-end.
- 🐛 **Mosaic Studio** — first run crashed with `RangeError: Invalid string length`:
  Mosaic inlines large same-origin assets referenced at many `url()` sites, and the
  multiplied output blew past V8's ~512MB string cap. Fixed by per-asset
  (`MAX_ASSET_BYTES`) and total-output (`MAX_TOTAL_INLINE_BYTES`) budgets — an
  over-budget asset is left as its original URL and counted in `stats.skippedLarge`
  instead of crashing the capture. Re-run the probe to measure Mosaic's content.

## Validate the *real* targets yourself

This container can't reach authenticated `studio.strategy.com`. To test a real
Sentinel / Mosaic Studio page, generate the console probe:

```bash
node scripts/sandbox-spike/build-snippet.js   # → out/console-snippet.js
```

Open the target page logged in, paste the snippet into the DevTools console, and
it downloads a `.sandbox.html`. Open that with the network **offline** and confirm
the numbers/labels are real editable text (not a blank shell or a canvas).

> The console probe inlines same-origin assets fully; cross-origin assets without
> permissive CORS are left as markers (in production the extension's background
> service worker inlines those without the CORS constraint). The probe is for
> confirming **content survives**, not pixel-perfect styling.
