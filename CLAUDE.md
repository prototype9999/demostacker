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

## Design system
The visual language (colour tokens, type, radii, shadows, buttons, and the Radix
primitives in `components/ui/`) is documented in [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md).
Style with CSS tokens, not hardcoded hex: `var(--panel)` for solid/floating surfaces
(cards, modals), `var(--input-bg)` for form fields, `var(--surface)` only for subtle
control tracks/hovers. Wrap studio pages in `.cs-app` to inherit the `.btn`/`.card`/`.input`
system. Default theme is light.

## Build / verify
- `npm run build` — Next.js static export; this is the type-check + lint + JSON-validation gate.
- `npm run dev` — local dev; use the in-app language selector to verify translations render
  (no raw `namespace.key` strings) across locales.
