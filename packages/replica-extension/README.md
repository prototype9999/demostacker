# DemoStacker — Chrome Extension

The DemoStacker capture extension (Web Store name: **DemoStacker**). Captures any
rendered web page as a self-contained HTML screen for **Replica Mode** demos, and
uploads it to the user's DemoStacker account. Deployed separately from the main app
(Chrome Web Store, unlisted first — see `STORE_LISTING.md`).

## What it does

1. The content script (`content.js`, bundled from `src/`) clones the active page,
   inlines all CSS / fonts / images, strips scripts, and injects the demo runtime —
   producing a self-contained screen that fires zero external requests.
2. The background service worker (`background.js`) bridges cross-origin fetches and
   uploads each screen to the DemoStacker API.
3. The side panel (`panel/`) handles connecting to DemoStacker, choosing a demo
   (new or existing), and triggering captures. It opens from the toolbar icon and
   stays docked while you browse.

## Architecture notes (DemoStacker specifics)

DemoStacker is a **static-export** Next.js app, so there is no Node API server. The
server-side "API" is a **Supabase Edge Function** (`supabase/functions/replica-screens`).
The extension uploads through it using the signed-in user's JWT, so Supabase
row-level security enforces ownership — no service key ever reaches the browser.

The auth handshake: the panel opens `…/extension-auth?ext=<extensionId>`; that page
reads the user's Supabase session and calls
`chrome.runtime.sendMessage(extensionId, { type: 'AUTH_TOKEN', accessToken, refreshToken, expiresAt, supabaseUrl, anonKey, … })`,
which `background.js` saves to `chrome.storage.local`. The refresh token lets the
background keep the session alive (`refreshAccessToken` / `authedFetch`) so uploads
don't 401 after the access token expires. The target demo is chosen in the panel.

## Build

```bash
npm install
npm run icons   # regenerate icons from the DemoStacker brand mark (public/favicon.png)
npm run build   # bundle src/content-entry.js -> content.js (esbuild)
npm run zip     # produce replica-extension.zip for the Chrome Web Store
```

`content.js` is committed so the unpacked extension loads without a build step.

## Load unpacked (development)

1. `npm run build`
2. Open `chrome://extensions`, enable **Developer mode**
3. **Load unpacked** → select this folder
4. Pin the extension, click it, **Connect DemoStacker**

> If you run DemoStacker locally, the panel's `DEFAULT_APP_URL` and the manifest's
> `externally_connectable.matches` must include your local origin
> (`http://localhost/*` is included by default).

## Permissions

Only `activeTab`, `scripting`, `storage`, and `<all_urls>` — the minimum needed.
`externally_connectable` (not a permission) lets the DemoStacker web app deliver the
auth token. Do **not** add `tabs`, `cookies`, `history`, `webRequest`,
`declarativeNetRequest`, or `identity`.
