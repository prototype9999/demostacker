# DemoStacker

> **Demo smarter. Close faster.**

> This is the product/feature reference. For setup, tech stack, and the platform
> security summary, see [`README.md`](README.md). For release history, see
> [`lib/changelog.ts`](lib/changelog.ts) (rendered on the in-app *What's New* page).

---

## Why DemoStacker Exists

Sales and pre-sales teams often struggle to find the right content — presentations, videos, talking points, customer stories — at the exact moment they need it during a prospect meeting. Content lives across shared drives, email threads, and bookmark folders, making it hard to stay sharp and on-message in front of a customer.

**DemoStacker solves this.** It gives teams one place to **build**, **organize**, **present**, and **share** customer-facing demo content — interactive walkthroughs, video mixes, product-page clones, PDFs, slides, and a live ROI calculator — so the right story is always one click away.

---

## Core Features

### Demo Studio
The authoring workspace where you create and edit demos. Every demo has a steps
rail, an annotation/canvas surface, a properties inspector, and editable
**Intro / Outro** pages. Three creation paths are surfaced on the **New Demo** screen:

- **Standard** — screenshot / screen-recording walkthroughs turned into clickable
  steps, with five element modes (**hotspot, arrow, tooltip, media, text**).
  Hotspots pair a styled **beacon** with a floating **call-out card** (12 snap
  positions or free drag with a pointer that keeps aiming at the target, rotate
  shortcut, spotlight and backdrop dim, step counter / back arrow / hover-reveal
  options). **Arrows** are drawn tail→head in four looks (solid, pulse, hollow,
  or an animated draw-in) with straight or curved shafts. Text and media modals
  edit **in place** — media uploads land in the Library — and every button opens
  **Button options** (text, styling, and a continue / next step / chapter / URL
  action). **Zoom areas** magnify a region with a magnification slider.
- **Video Mix** — combine recorded clips and still frames on a timeline with timed
  callouts and real clip playback, plus matching Intro/Outro pages. Elements
  placed on a clip **pause the footage** while on screen (on by default via the
  per-element *Pause video* toggle) until the viewer clicks — the button's action
  decides whether the clip continues in place or jumps elsewhere.
- **Sandbox Mode (beta)** — capture a web page as a live, self-contained HTML clone
  (DOM serialised, scripts stripped, CSS/fonts/images inlined). The content is real,
  editable HTML, so a sales engineer can personalise text and numbers with no
  engineering help, then wire clicks (navigate or overlay) so viewers can explore it.

Recording includes a **3-2-1 countdown**, 16:9 widescreen guidance, and a live
preview of exactly what is being captured. A global **Undo** spans the editor.

### Appearance & Themes
Demo settings' **Style** tab controls the demo-wide look, with a **live preview**
of the player beside the options:

- **Personal themes** — named color sets (accent, beacon style, card background,
  button colors) stored per user (`demo_themes` table) and managed from the
  **Manage themes** dialog, which carries its own live preview of the draft or
  selected theme. Applying a theme **snapshots** its colors into the demo
  (published players never read the themes table), and the user's **default**
  theme is stamped onto every demo they create.
- **Per-demo style** — default element accent and beacon style; individually
  styled elements keep their overrides, with an *Apply to all elements* reset.
- **Browser frame** — wraps the played demo in a browser window with traffic-light
  dots.
- **Share page background** — a color (swatches or custom hex) shown around the
  demo on its public `/d` and `/s` pages.
- **Player view** — classic ‹ Prev / dots / Next › buttons, or a slim **segmented
  progress bar** along the bottom: finished steps fill in, the current clip's
  segment fills live as it plays, hovering a segment previews that step, and
  clicking one jumps to it.

### Library
A unified home for your demos **and** the reusable assets you capture or upload —
video clips, images, and slides. Assets picked up in the Library flow directly into
the Video Mix and Standard editors.

### Browser Capture Extension
A **Chrome Manifest V3** extension (`packages/replica-extension/`) that captures any
web app screen straight into your Library. It runs as a docked **side panel** with a
one-click, token-based sign-in. Capture happens only on an explicit click; nothing is
collected in the background. See [Platform Security](README.md#platform-security).

### Stacks & Booth Mode
Group content into **Stacks** (formerly "Events"), managed from a left sidebar rail.
Each Stack can be toggled online/offline with auto-save, its topic cards reordered by
drag-and-drop, and the whole Stack duplicated. **Booth Mode** publishes a Stack live
and opens its hosted hub in one step — ideal for a trade-show booth or a shareable
link. A configurable **loop video** (or multi-video loop) plays on the idle/booth screen.

### Sharing, Teams & Analytics
- **One Share modal** for both internal and external access. External links use
  unguessable tokens (or a custom slug) with optional **expiry** and **require-email**
  gating.
- Share with specific **colleagues**, whole **Teams** (org-shared groups), or
  **everyone at your company**, with in-app + email notifications.
- **Sharing analytics** show how shared demos perform, with follow-up actions.
- **Brand profiles** — reusable branding for demos, private by default with opt-in
  org sharing.
- **Global search** finds demos and content shared with you.

### Organizations & Roles
Company-code signup places users into an **Organization**. A three-tier role model —
**Viewer / Creator / Admin** — plus an **Org Admin** console governs seats and
members; removal is a reversible disable/enable. Profiles carry an avatar, job title,
password management, and a locked role.

### Demo Hub
A multi-format content viewer that handles:
- **Video** — Vimeo and YouTube embeds with play/pause control
- **Interactive Demos** — Storylane product tours and analytics library apps embeds
- **Documents** — PDFs rendered inline
- **Images & Slides** — Static visual assets

Content is organized into **Topics** (e.g., *Customer Stories*, *AI Agents*, *Features*). A configurable **Loop Video** plays in the background when no specific topic is selected — ideal for a trade show booth or waiting screen.

### Live Annotation
Pause any content and draw on top of it in real time:
- Tools: pen, line, arrow, circle, rectangle, text, eraser
- Adjustable stroke width and color
- Annotations reset on content change

### ROI Calculator
An interactive, 3-step wizard that calculates cloud infrastructure savings from semantic-layer query caching:

1. **Company Size** — Starter / Growth / Enterprise segment
2. **Cloud Platforms** — Select active platforms (Snowflake, Databricks, BigQuery, Redshift, Azure Synapse, Athena)
3. **Spend Inputs** — Monthly cloud spend, workload mix, data access rate, deflection assumptions

Outputs include:
- Year 1 savings headline with Conservative / Base / Aggressive scenarios
- AI workload impact breakdown
- 3-year projection at multiple growth rates
- Cost of inaction estimate
- **PDF export** — a 2-page savings report ready to leave behind with the prospect
- **Email distribution** — on lead capture, a personalised HTML email with the PDF attached is sent to the prospect via Resend; an optional CC copy goes to the logged-in salesperson
- **Lead capture** — contact info and all calculator inputs/outputs are persisted to Supabase (`leads` table) and to `localStorage` as a fallback

### Admin Panel
A configuration interface for managing demo content:
- Add / edit / remove Stacks, Topics, and Content Items
- Upload or link media
- Toggle offline mode
- Generate a **USB Bundle** — a self-contained ZIP of the entire app and its content for use in air-gapped environments or at conferences without reliable Wi-Fi

### Multi-Language Support
The interface is fully translated into 6 languages:

| Code | Language |
|------|----------|
| `en` | English |
| `es` | Spanish |
| `fr` | French |
| `it` | Italian |
| `ja` | Japanese |
| `ko` | Korean |

Language preference is persisted to `localStorage`.

### Light / Dark Theme
The app defaults to a **light** theme, with a dark theme available from Account
preferences. Preference is persisted across sessions.

---

## Key Concepts

| Term | Definition |
|------|------------|
| **Stack** | A named configuration context (formerly "Event") — e.g. a specific customer engagement or trade show — that groups a set of Topics and a loop video. Can be published live via Booth Mode |
| **Topic** | A category of related content items within a Stack (e.g., "Customer Stories", "AI Agents") |
| **Content Item** | A single piece of content within a Topic — can be a video, PDF, embed, image, or interactive demo |
| **Demo** | An authored walkthrough created in the Studio — Standard, Video Mix, or Sandbox type |
| **Demo theme** | A named personal color set (accent, beacon style, card and button colors) any of your demos can apply; applied colors are snapshotted into the demo, and your default theme stamps new demos |
| **Library** | The unified store of your demos plus reusable assets (clips, images, slides) |
| **Loop Video** | A background video that plays on the idle/booth screen when no Topic is selected; often a brand or teaser reel |
| **Booth Mode** | Publishing a Stack live and opening its hosted hub in one step |
| **USB Bundle** | A self-contained ZIP file of the entire app and its assets, designed for offline use on a USB drive |
| **Deflection Rate** | In the ROI Calculator, the percentage of cloud queries intercepted and served from cache instead of the underlying data platform |
| **Scenario** | A Conservative / Base / Aggressive multiplier applied to the deflection rate to model best/worst case savings |

---

## Email Distribution

When a prospect submits their contact details in the ROI Calculator, the following sequence runs:

1. **PDF generation** — jsPDF builds a 2-page savings report client-side and encodes it as base64.
2. **Edge Function call** — the browser invokes the `send-roi-report` Supabase Edge Function, passing the lead payload, base64 PDF, and (if the user is logged in) the salesperson's email.
3. **Lead persistence** — the function writes the full lead record to the `leads` table in Supabase using the service-role client (bypasses RLS).
4. **Email send** — the function calls the Resend API (`POST https://api.resend.com/emails`) with:
   - **From:** `DemoStacker <noreply@demostacker.com>`
   - **To:** prospect's email
   - **CC:** salesperson email (optional, from authenticated session)
   - **Subject:** `Your DemoStacker ROI Report — <Company>`
   - **Attachment:** the base64-encoded PDF
5. **Fallback** — if the Edge Function call fails, the lead is still saved to `localStorage` and the user sees a "Saved locally" toast.

### Leads Table Schema

Defined in `supabase/migrations/20260513000001_create_leads.sql`:

| Column | Type | Notes |
|--------|------|-------|
| `id` | bigint | Auto-increment primary key |
| `user_id` | uuid | FK to `auth.users`; null for unauthenticated submits |
| `name`, `email`, `company` | text | Contact info |
| `size` / `size_label` | text | Customer segment |
| `platforms` / `platform_label` | text[] / text | Selected cloud platforms |
| `savings`, `spend`, `yr1`, `yr2`, `yr3`, `total3yr` | numeric | Calculated outputs |
| `pct_bill`, `consumption_pct`, `deflection_pct`, `ai_pct`, `bi_pct` | numeric | Input parameters |
| `sensitivity_mode` | text | `conservative` / `base` / `aggressive` |
| `growth_rate` | numeric | 15 / 25 / 35 (%) |
| `email_sent` | boolean | `true` when Resend call succeeds |
| `saved_at` | timestamptz | Auto-set on insert |

Row Level Security is enabled. Users can read and delete only their own leads; the Edge Function uses the service-role key to write (bypasses RLS). Anonymous inserts are permitted so unauthenticated sessions can still capture leads.

### Edge Function Secrets

Set these in the Supabase dashboard under **Project → Edge Functions → send-roi-report → Secrets**:

| Variable | Description |
|----------|-------------|
| `RESEND_API_KEY` | Resend API key for email delivery |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_ANON_KEY` | Supabase anonymous key (for JWT verification) |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key for writing leads (bypasses RLS) |

---

## Technology Stack

> A one-page tech-stack + platform-security summary (useful for IT / procurement
> enquiries) lives in [`README.md`](README.md#tech-stack).

| Layer | Technology | Notes |
|-------|-----------|-------|
| Framework | [Next.js 14](https://nextjs.org/) (App Router) | Static export (`output: 'export'`) — supports offline mode |
| Language | TypeScript 5 | |
| UI | React 18 + Radix UI | Dialog / Dropdown / Select primitives |
| Styling | Tailwind CSS 3.4 + CSS tokens | Light theme default; dark via `class` strategy |
| Database | [Supabase](https://supabase.com/) Postgres | Row-Level Security enforced; optional (see below) |
| Authentication | Supabase Auth | Email/password with email verification |
| File Storage | Supabase Storage | Demo screens & captured assets (RLS-scoped) |
| Server Logic | Supabase Edge Functions (Deno) | Leads, email, invites, share notifications |
| Video Playback | react-player 3 | Supports Vimeo, YouTube, uploaded clips |
| OCR | tesseract.js | On-device capture-overlay text detection (no external AI) |
| Internationalization | i18next + react-i18next | 6 locale JSON files |
| PDF Generation | jsPDF 4 | ROI Calculator export |
| Email Delivery | [Resend](https://resend.com/) | Reports & notifications via Edge Function |
| ZIP Packaging | JSZip 3 | USB bundle generation |
| Capture Extension | Chrome Manifest V3 | Side-panel screen capture (`packages/replica-extension/`) |
| Analytics | Vercel Analytics | Aggregate product usage |
| Deployment | [Vercel](https://vercel.com/) | Auto-deploy on push |
| Embedded Demos | analytics library apps, Storylane | Rendered via `<iframe>` |

### Supabase (Optional)
Supabase provides authentication and remote config persistence. If the environment variables below are not set, the app runs entirely client-side using `localStorage` — no backend required.

**Config loading priority:** Supabase → `localStorage` → `/public/config.json`

Email distribution additionally requires `RESEND_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` to be set in the Supabase Edge Function environment (see [Email Distribution](#email-distribution) below).

---

## Project Structure

```
demostacker/
├── app/
│   ├── (public)/               # Signed-out routes: login, help, checkout, whats-new, share viewers (/s, /d)
│   └── (app)/                  # Authenticated app
│       ├── studio/             # Demo Studio: edit, record, demos, content, brand, teams, analytics
│       ├── hub/                # Booth View / hosted hub
│       ├── admin/              # Admin panel
│       ├── org-admin/          # Organization settings & members
│       ├── account/            # Account & preferences
│       ├── calculator/         # ROI Calculator
│       └── extension-auth/     # Capture-extension sign-in handshake
├── components/                 # React components (studio editor, viewers, UI primitives)
├── lib/                        # Business logic
│   ├── calculator-engine.ts    # ROI calculation functions
│   ├── config-service.ts       # Multi-backend config loader
│   ├── supabase.ts             # Supabase client (null when unconfigured → offline mode)
│   ├── changelog.ts            # Source of truth for the What's New page
│   ├── org-service.ts / org-context.tsx   # Organizations
│   ├── studio/                 # Demo/asset/share/team/brand/org-admin services
│   │   ├── demo-service.ts, asset-service.ts, sandbox-*.ts, capture.ts, ocr.ts
│   │   └── share-service.ts, team-service.ts, collab-service.ts, search-service.ts
│   ├── types.ts                # Shared TypeScript types
│   └── i18n/                   # i18n setup + 6 locale files
├── packages/replica-extension/ # Chrome MV3 capture extension (background, panel, content)
├── public/                     # Static assets (config.json, logos, offline.html)
├── scripts/                    # generate-html.js, package-usb.js
└── supabase/
    ├── functions/              # Edge Functions: send-roi-report, invite-user, notify-colleague,
    │                           #   send-share-invite, generate-demo-steps, notify-first-open,
    │                           #   notify-hub-question, notify-org-library
    │                           # NOTE: sources here are NOT auto-deployed — each function must be
    │                           #   deployed to the Supabase project when added or changed
    └── migrations/             # Postgres schema, RLS policies, and SECURITY DEFINER RPCs
```

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | No | Supabase project URL for auth and remote config |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | No | Supabase anonymous public key |
| `RESEND_API_KEY` | Yes (email) | Resend API key — set in Supabase Edge Function secrets |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (email) | Service-role key used by the Edge Function to write leads (bypasses RLS) |

Without the Supabase variables the app works fully offline using `localStorage` and the bundled `config.json`. Without `RESEND_API_KEY` the email step is skipped and leads are saved locally only.

---

## NPM Scripts

| Script | Command | Description |
|--------|---------|-------------|
| Dev server | `npm run dev` | Start local development server |
| Production build | `npm run build` | Build optimized Next.js output |
| Offline HTML | `npm run build:html` | Generate standalone `offline.html` |
| USB bundle | `npm run build:usb` | Full build + offline HTML + ZIP package |

---

## Design System

**Brand Colors:**
- Orange accent: `#FCA311` — used for active states, borders, CTAs
- Dark header: `#14213D`

**Dark theme (default):**
- Background: `#060A12`
- Hub background: `#000000`
- Surface cards: `rgba(255,255,255,0.03)`
- Text: `#E5E5E5`

**Light theme:**
- Background: `#E5E5E5`
- Text: `#14213D`
- Sidebar: `#CACACA`

**Typography:** Inter (system-ui fallback). The ROI Calculator uses DM Sans + DM Serif Display.

---

## Deployment

DemoStacker deploys automatically to **Vercel** on push. The build command is `npm run build:usb`, which produces both the standard Next.js output and a self-contained offline bundle.

For air-gapped or offline environments, use the USB bundle:
```bash
npm run build:usb
# Output: demostacker-usb.zip — copy to USB and open offline.html in a browser
```
