---
name: verify
description: How to run and drive DemoStacker locally for end-to-end verification, including a mock Supabase backend for authenticated flows.
---

# Verifying DemoStacker changes

## Build gate
`npm run build` — Next.js static export; doubles as type-check + lint + locale-JSON validation.
The route table it prints is the source of truth for which pages exist.

## Running the app
`npm run dev` (port 3000). Without Supabase env vars the app runs in "offline" mode:
`lib/supabase.ts` exports `null`, every gated page shows offline notices, and
`useOrg()` yields `role: null` — so `/org-admin` (needs `canManageOrg`) and creator
surfaces are unreachable. Static export uses trailing slashes (`/studio/content/` → 308).

## Authenticated flows without real credentials
Point the app at a local mock of the Supabase REST/auth API:

1. `.env.local` (gitignored via `*.local`):
   `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9999` + any `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
2. Mock server essentials (plain node http, CORS `*`, JSON):
   - `GET /auth/v1/user` → user object (id must match your seeded profile).
   - `GET /rest/v1/profiles` → single object `{ role, is_superadmin, disabled, full_name, avatar, organizations: {...} }`
     (org-context selects with an embedded `organizations(*)`). `role: 'admin'` unlocks Org Admin.
   - `POST /rest/v1/rpc/list_org_members` → roster array (`id, full_name, email, role, created_at`).
   - Tables as needed (`teams`, `team_members`, …); default any other `GET /rest/v1/*` to `[]`,
     and to 406 when the request `Accept` contains `pgrst.object` (`.single()` callers degrade cleanly).
3. Seed the browser session before page load (Playwright `addInitScript`):
   - `localStorage['sb-127-auth-token']` = JSON session `{ access_token: <fake JWT with future exp>, refresh_token, token_type: 'bearer', expires_at: <future>, user: {...} }`.
     Key is `sb-<hostname first label>-auth-token`, so `127` for `127.0.0.1`.
   - `localStorage['demostacker_language']` = locale code to test i18n (en/es/fr/it/ja/ko).
4. Drive with Playwright: `chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })`
   (do NOT `playwright install`; the preinstalled browser version differs from npm's pin).

## Flows worth driving
- Studio sub-nav tabs per role (`components/SubNav.tsx`) at `/studio/content`.
- `/org-admin` internal tabs (General/Members/Teams/Security/Usage), incl. `?tab=` deep links.
- Flash messages surface via the org-admin status banner, not toasts.

## Gotchas
- `useSearchParams` needs a `<Suspense>` wrapper for the static export build; reading
  `window.location.search` in a `useState` initializer misses client-side navigations
  (URL not yet committed when the destination page first renders).
- Kill the dev server and delete `.env.local` when done.
