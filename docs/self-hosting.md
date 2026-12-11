# Self-hosting DemoStacker (Community Edition)

DemoStacker CE is Apache-2.0. You can run it offline, on your own Vercel/Node
host, or behind Docker. Paid Cloud features (AI Assist, Stripe seat billing) are
**not** included unless you deploy the private Cloud overlay.

## 1. Quick offline mode

```bash
cp .env.example .env   # leave Supabase blank
npm install
npm run dev
```

Opens at http://localhost:3000 using `localStorage` + `public/config.json`.

## 2. Full stack (recommended)

1. Create a [Supabase](https://supabase.com) project.
2. Apply SQL migrations from `supabase/migrations/` (SQL editor or Supabase CLI).
3. Create a Storage bucket for media if your studio uploads require it (see existing migrations).
4. Copy `.env.example` → `.env` and set:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_DEMOSTACKER_EDITION=ce
```

5. For email (ROI reports / invites), set Edge Function secrets:

```text
RESEND_API_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
```

6. Run:

```bash
npm install
npm run build
npm start
```

### Seats

Org Admin (and the platform owner `/admin` console) manage `seat_limit`.
`0` means unlimited. Login blocks new members when the org is full.

## 3. Builds

| Command | Use |
|---------|-----|
| `npm run build` | Server build (includes `/api/billing/*` for Cloud) |
| `npm run build:static` / `build:usb` | Static export for USB/CDN — parks `app/api` during the build |
| `DEMOSTACKER_SERVER=1` or `NEXT_PUBLIC_DEMOSTACKER_EDITION=cloud` | Standalone Node output for Docker/Cloud |

## 4. Docker

```bash
cp .env.example .env
# fill Supabase values
docker compose up --build
```

The image expects Next.js `output: 'standalone'` (`DEMOSTACKER_SERVER=1` in the Dockerfile).

## 5. Community vs Cloud

| | Community (this repo) | Cloud (hosted by us) |
|--|----------------------|----------------------|
| License | Apache-2.0 | Commercial + CE core |
| Price | $0 software | $10 / seat / month |
| AI Assist | Not included | Paid plugin |
| Who runs infra | You | DemoStacker |

See [www.demostacker.com/pricing](https://www.demostacker.com/pricing/), or [README](../README.md#community-edition-vs-cloud).

Opening `/` on your install takes you straight to the studio (or the sign-in page).
The marketing website is not part of this repository.

AI Assist's UI is in this repo, but the AI runs only on DemoStacker Cloud. The
`generate-demo-steps` Edge Function here is a stub that answers
`501 AI_NOT_AVAILABLE`, and the AI buttons stay hidden in Community Edition.
See [Cloud extensions](cloud-extensions.md) for the contract.
