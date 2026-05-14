# DemoStacker

> **Get better prepared for your customer engagements.**

---

## Why DemoStacker Exists

Sales and pre-sales teams often struggle to find the right content — presentations, videos, talking points, customer stories — at the exact moment they need it during a prospect meeting. Content lives across shared drives, email threads, and bookmark folders, making it hard to stay sharp and on-message in front of a customer.

**DemoStacker solves this.** It gives you a single, curated hub where all your demo content is organized by topic and ready to present. Whether you're walking through a product demo, referencing a customer success story, or calculating ROI live in a meeting, everything is one click away.

---

## Core Features

### Demo Hub
A multi-format content viewer that handles:
- **Video** — Vimeo and YouTube embeds with play/pause control
- **Interactive Demos** — Storylane product tours and MicroStrategy Library embeds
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
- Add / edit / remove Events, Topics, and Content Items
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

### Dark / Light Theme
Toggle between a dark theme (default, optimized for demo rooms) and a light theme. Preference is persisted across sessions.

---

## Key Concepts

| Term | Definition |
|------|------------|
| **Event** | A named configuration context (e.g., a specific customer engagement or trade show) that groups a set of Topics and a Loop Video |
| **Topic** | A category of related content items within an Event (e.g., "Customer Stories", "AI Agents") |
| **Content Item** | A single piece of content within a Topic — can be a video, PDF, embed, image, or interactive demo |
| **Loop Video** | A background video that plays when no Topic is selected; often a brand or teaser reel |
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
   - **From:** `Strategy Mosaic <noreply@demostacker.com>`
   - **To:** prospect's email
   - **CC:** salesperson email (optional, from authenticated session)
   - **Subject:** `Your Mosaic ROI Report — <Company>`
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

| Layer | Technology | Notes |
|-------|-----------|-------|
| Framework | [Next.js 14](https://nextjs.org/) (App Router) | Static export support for offline mode |
| Language | TypeScript 5 | Strict mode enabled |
| UI | React 18 | |
| Styling | Tailwind CSS 3.4 | Dark mode via `class` strategy |
| Auth & Persistence | [Supabase](https://supabase.com/) | Optional — see below |
| Video Playback | react-player 3 | Supports Vimeo, YouTube |
| Internationalization | i18next + react-i18next | 6 locale JSON files |
| PDF Generation | jsPDF 4 | ROI Calculator export |
| Excel Export | XLSX 0.18 | Lead data export |
| Email Delivery | [Resend](https://resend.com/) | ROI report distribution via Supabase Edge Function |
| ZIP Packaging | JSZip 3 | USB bundle generation |
| Deployment | [Vercel](https://vercel.com/) | Auto-deploy on push |
| Embedded Demos | MicroStrategy Library, Storylane | Rendered via `<iframe>` |

### Supabase (Optional)
Supabase provides authentication and remote config persistence. If the environment variables below are not set, the app runs entirely client-side using `localStorage` — no backend required.

**Config loading priority:** Supabase → `localStorage` → `/public/config.json`

Email distribution additionally requires `RESEND_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` to be set in the Supabase Edge Function environment (see [Email Distribution](#email-distribution) below).

---

## Project Structure

```
demohub/
├── app/                    # Next.js App Router pages
│   ├── page.tsx            # Main Demo Hub
│   ├── calculator/         # ROI Calculator page
│   ├── login/              # Authentication
│   └── admin/              # Admin panel
├── components/             # React components
│   ├── MosaicCalculator.tsx    # Full ROI calculator UI
│   ├── ContentViewer.tsx       # Polymorphic content renderer
│   ├── AnnotationCanvas.tsx    # Drawing overlay
│   ├── AnnotationToolbar.tsx   # Drawing tool controls
│   ├── TopicSidebar.tsx        # Topic/content navigation
│   ├── Banner.tsx              # App header
│   ├── TabBar.tsx              # Hub / Calculator navigation
│   ├── LanguageSelector.tsx    # Language picker
│   └── ThemeToggle.tsx         # Dark/light toggle
├── lib/                    # Business logic
│   ├── calculator-engine.ts    # ROI calculation functions
│   ├── config-service.ts       # Multi-backend config loader
│   ├── supabase.ts             # Supabase client
│   ├── types.ts                # Shared TypeScript types
│   └── i18n/                   # i18n setup + locale files
├── public/                 # Static assets
│   ├── config.json             # Default event/topic/video config
│   ├── strategy-logo.svg       # Brand logo
│   └── offline.html            # Generated offline entry point
├── scripts/                # Build utilities
│   ├── generate-html.js        # Generates standalone offline HTML
│   └── package-usb.js          # Packages app into a USB ZIP
└── supabase/               # Supabase backend
    ├── functions/
    │   └── send-roi-report/    # Edge Function: persist lead + send email via Resend
    │       └── index.ts
    └── migrations/
        └── 20260513000001_create_leads.sql   # leads table schema + RLS policies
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
