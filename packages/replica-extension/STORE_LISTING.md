# Chrome Web Store — Submission Pack (DemoStacker Replica)

Everything you need to paste into the Web Store developer dashboard. Approach:
**publish unlisted first**, convert to public once capture quality is proven.

## Item name
DemoStacker

## Short description (≤ 132 chars)
> Capture any web app screen as a self-contained, editable HTML clone for your DemoStacker product demos.

(102 characters.)

## Detailed description
> DemoStacker Replica turns any web page you visit into a pixel-accurate, fully
> self-contained HTML screen you can edit and stitch into a click-through product
> demo — without touching the real app.
>
> • One click captures the current screen: all styles, fonts, and images are
>   inlined so the result renders offline with zero external requests.
> • Build a whole flow by capturing each screen as you navigate.
> • Captured screens upload straight to your own DemoStacker account, where you
>   swap text and data, add guides, and mask sensitive values.
>
> You stay in control: nothing is captured or uploaded until you explicitly click
> Capture. All processing happens locally in your browser.

## Category
Developer Tools (or Productivity)

## Permission justifications (paste into the dashboard)

**host_permissions / `<all_urls>`** — DemoStacker Replica must capture the DOM of
any web application the user navigates to, including third-party SaaS products
they do not own or control. This is the sole purpose of the extension. No page
content is transmitted to any server without explicit user action. All DOM
processing happens locally in the browser. Captured data is uploaded only to the
user's own DemoStacker account when they explicitly trigger a capture — the
side panel's "Capture screen" button, or the Shift+C shortcut during a
recording session they started.

**activeTab** — Used to inject the capture script into the currently active tab
when the user clicks the extension toolbar button.

**scripting** — Used to programmatically inject the capture content script into
the active tab on user gesture.

**storage** — Used to persist the user's DemoStacker authentication token and the
list of captured screens between capture sessions.

> Note: the extension also declares `externally_connectable` (not a permission)
> so the DemoStacker web app can hand the extension a short-lived auth token
> during the connect flow. No `tabs`, `cookies`, `history`, `webRequest`,
> `declarativeNetRequest`, or `identity` permissions are requested.

## Privacy policy URL
Host `PRIVACY.md` (below) at a stable public URL — e.g. `https://demostacker.com/privacy`
— and paste that URL into the dashboard. Required for any extension requesting
`<all_urls>`.

## Screenshots (1280×800 or 640×400)
- [ ] Side panel connected, about to capture a screen
- [ ] Side panel mid-session: Capture screen button, status line, screen counter
- [ ] The captured screen open in the DemoStacker Replica editor
- [ ] The Personalize panel swapping a value across screens

## Pre-submit checklist
- [ ] `npm run build` (regenerates `content.js`)
- [x] Brand-mark icons in place (16/48/128, generated from the DemoStacker mark)
- [ ] `npm run zip` → upload `replica-extension.zip`
- [ ] Privacy policy live at a public URL
- [ ] Tested on Chrome stable via "Load unpacked"
- [ ] Auth flow tested end-to-end with a real DemoStacker account
- [ ] $5 one-time developer fee paid
- [ ] **Visibility: Unlisted** for the first release

## Expected review time
- Unlisted: ~1–3 business days
- Public with `<all_urls>`: 2–4 weeks (mandatory manual review) — convert later
