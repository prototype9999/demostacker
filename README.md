# DemoStacker

> **Demo smarter. Close faster.**

DemoStacker is a demo enablement platform for sales and pre-sales teams. It gives
you one place to **build**, **organize**, **present**, and **share** customer-facing
demo content — interactive product walkthroughs, screen recordings, video mixes,
PDFs, slides, and a live ROI calculator — so you always have the right story ready
in front of a prospect.

For the full product/feature reference, see [`DEMOSTACKER.md`](DEMOSTACKER.md).
For the design language, see [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md).
For release history, see the in-app [What's New](app/(marketing)/whats-new/page.tsx)
page (source of truth: [`lib/changelog.ts`](lib/changelog.ts)).

---

## What you can do

- **Demo Studio** — author demos of several types:
  - **Standard** — screenshot/screen-recording walkthroughs with clickable steps,
    hotspots with floating call-out cards, arrows, tooltips, media/text modals,
    zoom areas, and Intro/Outro pages.
  - **Video Mix** — combine recorded clips and still frames on a timeline with
    timed callouts that pause the footage until the viewer clicks.
  - **Sandbox Mode (beta)** — capture a web page as a live, self-contained HTML
    clone you can personalise (text/numbers) and make clickable — no engineering
    required.
- **Appearance & themes** — named **workspace color themes** shared across the
  organization (applied colors are snapshotted per demo; the workspace default
  stamps new demos), plus per-demo accent/beacon style, an optional
  browser-window frame, a share-page background color, and a choice of player
  navigation (classic buttons or a segmented progress bar) — all with a live
  preview in Demo settings.
- **Library** — a single home for your demos and the clips, images, and slides you
  capture or upload, reusable across the studio.
- **Browser capture extension** — a Manifest V3 side-panel extension that captures
  any web app screen straight into your Library over a short-lived, authorized token.
- **Stacks & Booth Mode** — group content into Stacks and publish one live for a
  trade-show booth or a shareable hosted hub (with an offline/USB bundle option).
- **Sharing, teams & analytics** — share with specific colleagues, whole Teams, or
  everyone at your company; internal + external links in one Share modal; sharing
  analytics and follow-ups; reusable brand profiles.
- **Organizations & roles** — company-code signup, a Viewer / Creator / Admin role
  system, and an Org Admin console for seats and members.
- **ROI Calculator** — a guided wizard that models cloud savings, exports a
  branded PDF, and emails a leave-behind report to the prospect.
- **Internationalization** — the UI ships in 6 locales (`en, es, fr, it, ja, ko`).

---

## Quick start

```bash
npm install
npm run dev        # local dev server (http://localhost:3000)
npm run build      # production build — also the type-check / lint / i18n-JSON gate
```

DemoStacker runs **fully client-side with no backend** if Supabase environment
variables are absent — config falls back to `localStorage` and the bundled
`public/config.json`. Add the Supabase variables below to enable accounts,
persistence, sharing, and the studio.

### Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | No¹ | Supabase project URL (auth, database, storage) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | No¹ | Supabase anon/publishable key (client-side, RLS-scoped) |
| `RESEND_API_KEY` | Server² | Resend API key for outbound email — set as an Edge Function secret |
| `SUPABASE_SERVICE_ROLE_KEY` | Server² | Service-role key used **only** by Edge Functions — never shipped to the browser |
| `NEW_RELIC_LICENSE_KEY` | No³ | New Relic ingest license key — enables the APM agent (`npm run dev:apm`) |
| `NEW_RELIC_APP_NAME` | No³ | New Relic application name (defaults to `demostacker`) |
| `NEXT_PUBLIC_NEW_RELIC_*` | No⁴ | New Relic Browser monitoring config (public by design) — full list in `.env.example` |

¹ Without these the app runs in offline/local-only mode.
² Set in the Supabase dashboard under **Edge Functions → Secrets**, not in the web app.
³ Local-only (`.env.local`); the agent stays disabled when the license key is absent. See [Monitoring](#monitoring-new-relic-apm).
⁴ Build-time inlined — set in Vercel env vars and redeploy. See [Monitoring (New Relic Browser)](#monitoring-new-relic-browser).

### NPM scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Local development server |
| `npm run dev:apm` | Local development server instrumented with the New Relic APM agent |
| `npm run build` | Next.js production build (static export) |
| `npm run build:html` | Generate the standalone offline HTML |
| `npm run build:usb` | Full build + offline HTML + self-contained USB ZIP |

### Monitoring (New Relic APM)

The [New Relic Node.js APM agent](https://docs.newrelic.com/docs/apm/agents/nodejs-agent/)
(`newrelic` package, configured in `newrelic.js`) can instrument any Node process
that runs the app:

```bash
cp .env.example .env.local       # then paste your license key into .env.local
npm run dev:apm                  # dev server preloaded with the agent (-r newrelic)
```

Generate some traffic (open a few pages), then use **Test the connection** in the
New Relic install wizard — data appears under the app name `demostacker` (override
with `NEW_RELIC_APP_NAME`). The agent is a no-op when `NEW_RELIC_LICENSE_KEY` is
unset, so plain `npm run dev` and CI builds are unaffected.

> **Note:** DemoStacker deploys as a static export (`output: 'export'`) — in
> production there is no Node server for an APM agent to attach to. The APM
> agent only reports from environments that actually run Node (local dev, or a
> future server deployment). Production telemetry comes from Browser
> monitoring, below.

### Monitoring (New Relic Browser)

[New Relic Browser monitoring](https://docs.newrelic.com/docs/browser/browser-monitoring/getting-started/introduction-browser-monitoring/)
covers the deployed static site: page views, route changes, JS errors, AJAX
timings, and Core Web Vitals. `components/NewRelicBrowser.tsx` (mounted in
`app/layout.tsx`) lazy-loads the
[`@newrelic/browser-agent`](https://www.npmjs.com/package/@newrelic/browser-agent)
when the `NEXT_PUBLIC_NEW_RELIC_*` variables are set, and is a complete no-op
when they aren't.

Setup:

1. In New Relic: **Integrations & Agents → Browser monitoring**, choose the
   **copy/paste** method and create/select the browser app.
2. From the generated snippet, copy the values of `licenseKey`,
   `applicationID`, and `accountID` (plus `trustKey` / `agentID` if they
   differ) into the matching `NEXT_PUBLIC_NEW_RELIC_*` variables — see
   `.env.example` for the full list.
3. Set them in Vercel (**Settings → Environment Variables**) and **redeploy** —
   `NEXT_PUBLIC_` values are inlined at build time, so a redeploy is required.
   For local verification put them in `.env.local` and run `npm run dev`.

These values are intentionally public (they ship in the page source on every
Browser-monitored site); the server-side `NEW_RELIC_LICENSE_KEY` ingest key is
**not** one of them and must never be given a `NEXT_PUBLIC_` prefix.

---

## Tech stack

_This section is a sharing/reference summary — useful when fielding platform,
architecture, or security questions from IT and procurement teams._

### Application

| Layer | Technology | Notes |
|-------|-----------|-------|
| Framework | **Next.js 14** (App Router) | Static export (`output: 'export'`) — no long-running Node server for the web app |
| Language | **TypeScript 5** | |
| UI | **React 18** | Radix UI primitives (Dialog, Dropdown, Select) |
| Styling | **Tailwind CSS 3.4** + CSS design tokens | Light theme default; see `docs/DESIGN_SYSTEM.md` |
| i18n | **i18next / react-i18next** | 6 locales, `en` fallback |
| Video | **react-player 3** | Vimeo / YouTube / uploaded clips |
| PDF | **jsPDF 4** | Client-side ROI report generation |
| OCR | **tesseract.js** | On-device text detection for capture overlays (no external AI service) |
| Packaging | **JSZip 3** | Offline USB bundle |
| Analytics | **Vercel Analytics** | Aggregate product usage |
| Monitoring | **New Relic** | Browser agent in production (opt-in via env vars); Node APM agent for local dev |

### Backend & infrastructure

| Concern | Technology | Notes |
|---------|-----------|-------|
| Hosting / CDN | **Vercel** | Static assets served over HTTPS; auto-deploy on push |
| Database | **Supabase Postgres** | All app data; Row-Level Security enforced |
| Authentication | **Supabase Auth** | Email/password with email verification |
| File storage | **Supabase Storage** | Demo screens, captured assets, media (RLS-scoped) |
| Server logic | **Supabase Edge Functions** (Deno) | Privileged operations: lead capture, email, invites, share notifications |
| Transactional email | **Resend** | ROI reports and share/colleague notifications |
| Browser extension | **Chrome Manifest V3** | Side-panel capture tool; see `packages/replica-extension/` |

### Integrations rendered in-product

- **MicroStrategy Library** and **Storylane** interactive demos (embedded via `<iframe>`).

---

## Platform security

DemoStacker is designed to keep each customer's demo content and prospect data
isolated and access-controlled. Highlights for security review:

**Authentication & sessions**
- Identity is handled by **Supabase Auth** (email/password with email
  verification). The web app never stores raw passwords; sessions use Supabase's
  JWT-based tokens.
- The browser holds only the **anon/publishable** Supabase key, which is
  RLS-scoped by design. Privileged keys are never shipped to the client.

**Authorization & multi-tenant isolation**
- **Row-Level Security (RLS) is enabled on application tables.** Users can only
  read/write rows they own or that have been explicitly shared with them, scoped
  by `organization_id`.
- Privilege-escalation surfaces are locked down with **column-level grants**
  (e.g. a user may update only their own `full_name`, not `role`,
  `organization_id`, or the platform-owner flag). Legitimate admin changes go
  through **`SECURITY DEFINER` RPCs** that check the caller's authority server-side.
- A three-tier role model (**Viewer / Creator / Admin**) plus an org-level admin
  console governs what members can do; user removal is a reversible
  disable/enable rather than a hard delete.

**Sharing controls**
- Internal shares are scoped to specific colleagues, Teams, or an entire
  organization. External/public shares use unguessable tokens (or a custom slug)
  and support **expiry dates** and an optional **require-email** gate; email
  verification acts as the access control for public links (no shared-password
  scheme).

**Privileged server operations**
- Operations that must bypass RLS (writing captured leads, sending email,
  inviting users) run **only inside Supabase Edge Functions** using the
  service-role key held as a server-side secret — never exposed to the browser.

**Data handling**
- Prospect PII captured by the ROI calculator (the `leads` table) is written only
  by the server-side Edge Function and readable only by its owner under RLS.
- Transactional email is sent via **Resend**; API keys live in Edge Function
  secrets.

**Transport & browser hardening** (configured in `vercel.json`)
- All traffic is HTTPS with **HSTS** (`max-age=63072000; includeSubDomains; preload`).
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`,
  `Referrer-Policy: strict-origin-when-cross-origin`, and a
  `Permissions-Policy` disabling camera, microphone, and geolocation.

**Browser capture extension** (`packages/replica-extension/`)
- Manifest V3, requesting only `activeTab`, `scripting`, `storage`, and
  `sidePanel` permissions.
- **No background or automatic collection** — a page is only read when the user
  explicitly clicks capture. No browsing history, cookies, or network
  interception.
- Captures upload **only to the user's own account** using a **short-lived
  authorization token**, and land under that account's RLS-protected storage.
- `externally_connectable` is restricted to `*.demostacker.com` (and localhost
  for development). See `packages/replica-extension/PRIVACY.md`.

> **Note:** Supabase project keys and Resend credentials are configuration, not
> code. They are provisioned per deployment and are not committed to this
> repository.

---

## Project layout

```
app/                      # Next.js App Router
  (marketing)/            # Public site: landing, login, privacy, what's-new, share viewers
  (app)/                  # Authenticated app: studio, hub, admin, org-admin, account, calculator
components/               # React components (studio editor, viewers, UI primitives)
lib/                      # Business logic
  studio/                 # Demo/asset/share/team/org services, capture, sandbox, OCR
  i18n/                   # i18next setup + 6 locale files
  changelog.ts            # Source of truth for the What's New page
packages/replica-extension/  # Chrome MV3 capture extension
supabase/
  functions/              # Edge Functions (Deno): email, invites, notifications, demo steps
  migrations/             # Postgres schema, RLS policies, RPCs
scripts/                  # Offline HTML + USB bundle generators
docs/DESIGN_SYSTEM.md     # Colour tokens, type, components
```

---

## Contributing

Read [`CLAUDE.md`](CLAUDE.md) before making changes — in particular the
**i18n rule**: every new user-facing string must be added to all six locale files
with real translations. `npm run build` validates the locale JSON and is the
type-check/lint gate.
