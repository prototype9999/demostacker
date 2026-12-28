# DemoStacker — contributor notes for Claude

## Internationalization (i18n) — required for every change

This app ships **6 locales**: `en, es, fr, it, ja, ko` — JSON files under
`lib/i18n/locales/`, registered in `lib/i18n/index.ts` (`fallbackLng: 'en'`). Strings are
read with `react-i18next` (`const { t } = useTranslation()` → `t('namespace.key')`).

**Rule: any new user-facing string must be added to ALL six locale files with real
translations — not just `en.json`.** Do not rely on the English fallback for shipped features.

When adding/most editing UI text:
- Add the key to `en.json` first (source of truth), then add the **translated** value to
  `es`, `fr`, `it`, `ja`, `ko` with the **same key path**.
- Preserve interpolation placeholders exactly: `{{count}}`, `{{n}}`, `{{current}}`,
  `{{total}}`, `{{date}}`, etc.
- Preserve glyphs that are part of the string: `+`, `→`, `›`, `…`.
- For pluralized keys use the `_one` / `_other` suffixes. `ja`/`ko` have no plural
  distinction, so both suffixes take the same value (i18next still resolves `_other`).
- Keep purely technical tokens untranslated (e.g. `URL`, `https://…`).
- Invalid JSON breaks `npm run build`, so a successful build also validates the locale edits.

## Repository scope
This public repo is the **product only**. The marketing website (landing, features,
pricing, about, community, privacy) lives in a separate private repo
(`demostacker-website`) at www.demostacker.com — do not add marketing pages here.
Link out with `SITE_URL` / `CLOUD_APP_URL` from `lib/site.ts`. App routes that stay
here even for signed-out visitors: `/login`, `/reset`, `/help`, `/checkout`,
`/whats-new`, `/s`, `/d`; `/` redirects into the studio.

## Paid / Cloud-only features (open core)
UI, entitlement checks and endpoint *contracts* live here; proprietary logic (AI
prompts, model calls) lives in the private `demostacker-cloud` repo, which deploys
Edge Functions with the same names to the Cloud project only. Never implement paid
logic in this repo, and never load private code in the browser. This repo ships
stubs that answer `501 { code: 'AI_NOT_AVAILABLE' }`. Contract:
[`docs/cloud-extensions.md`](docs/cloud-extensions.md).

## Design system
The visual language (colour tokens, type, radii, shadows, buttons, and the Radix
primitives in `components/ui/`) is documented in [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md).
Style with CSS tokens, not hardcoded hex: `var(--panel)` for solid/floating surfaces
(cards, modals), `var(--input-bg)` for form fields, `var(--surface)` only for subtle
control tracks/hovers. Wrap studio pages in `.cs-app` to inherit the `.btn`/`.card`/`.input`
system. Default theme is light.

## Help Center docs (`docs/help/`)

The public in-app Help Center (`/help`, "?" icon in the top bar) is compiled from
markdown in `docs/help/` by `scripts/build-help.mjs` (runs on `predev`/`prebuild`;
lint standalone with `npm run build:help`). The parser is **strict** — unknown
syntax fails the build with a `file:line` message. Docs ship with the feature:
**when a PR changes user-facing behavior, update the matching article in the same
PR** and bump its `updated:` frontmatter date.

Authoring rules:
- Frontmatter: `slug, title, section (see sections.json), order, summary,
  updated (YYYY-MM-DD), roles?` (comma list of `creator, presenter, certifier, org-admin`).
- Body dialect: `## h2` only at article level; `- item` lists; `> [!NOTE]` / `> [!WARN]`
  callouts; `:::steps` … `:::` containers with `### Step title {role=creator}` steps;
  media slots `![Caption](/docs/<slug>/x.png)`, `!video[…](…)`, `!embed[…](https://…)`;
  inline `**bold**`, `*italic*`, `` `code` ``, `[text](url)`. Cross-link articles with
  `[text](/help/?article=<slug>)`.
- Missing local media renders as a styled placeholder automatically — drop the file
  under `public/docs/<slug>/` (screenshots can be captured with
  `scripts/capture-help-shots.mjs`) and rebuild to fill the slot.
- **Article bodies are English-only by design** (same policy as `lib/changelog.ts` /
  What's New). Help Center *chrome* strings live in the `help.*` i18n namespace and
  DO follow the six-locale rule above.
- Screenshots show **fictional data only** (the "Acme Ops" sample app in `scripts/help-shots/`) —
  no real companies or people. Retake them with the script when the UI changes.
- The build rejects articles containing the former brand names (see `BANNED` in `build-help.mjs`).
- `lib/help/content.generated.json` is a gitignored build artifact — never edit or commit it.

## Build / verify
- `npm run build` — Next.js static export; this is the type-check + lint + JSON-validation gate.
- `npm run dev` — local dev; use the in-app language selector to verify translations render
  (no raw `namespace.key` strings) across locales.
