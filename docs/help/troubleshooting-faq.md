---
slug: troubleshooting-faq
title: Troubleshooting & FAQ
section: getting-started
order: 6
summary: Quick answers to the questions we hear most, and fixes for common hiccups.
updated: 2026-12-28
---
## Signing in and roles

- **I can't reach Studio or Org Admin.** Your role decides what you see: **Viewers** present and watch, **Creators** author content, **Admins** also manage the organization. Ask your org admin to adjust your role — it takes effect on your next sign-in.
- **I forgot my password.** Choose **Forgot password?** on the sign-in page to get a reset link by email. An org admin can also send the link, or set a temporary password, from **Org Admin → Members**.
- **My colleague can't sign up.** Signup needs your organization's **company code**. Org admins can also send email invites from the Org Admin console.

## Capture extension

- **The panel says it can't create a demo (401).** Open the panel and choose **Connect DemoStacker** again — the authorization handshake issues a fresh token. Recent extension versions refresh the session automatically, so also check you are on the latest version in `chrome://extensions`.
- **"Couldn't save the recording" / "Storage error: 400".** Signing out of the DemoStacker web app also signs the extension out, so the upload is rejected. Your recording is **not lost** — don't press Discard. Choose **Reconnect DemoStacker** (or **Connect DemoStacker**), sign in, then press **Try again** and the upload completes.
- **My recording or screenshots show the capture bar.** Update the extension: the on-page bar has been removed entirely. Every capture is now triggered from the side panel or with the **Shift+C** shortcut, so no control can appear inside your screenshots, clones, or clips.

## Presenting and embeds

- **An embedded website refuses to load.** Some sites do not allow being shown inside another page. Use the **Open in new tab** link on the item, or capture the page with [Sandbox Mode](/help/?article=sandbox-mode) instead.
- **Videos don't autoplay with sound.** Browsers only allow muted autoplay. A video that starts by itself plays muted by design; sound comes on when someone clicks.
- **Colors or text look wrong in a Sandbox clone.** Pages drawn with `canvas` (charts, maps) can't be captured as editable HTML — those regions come through as flat images. Capture a short clip for those screens instead.

## Sharing

- **A prospect says the link is dead.** Check the link's **expiry date** in the Share modal, and whether the link's **Require details to view** setting only accepts certain **email domains** — a viewer using another address can't get past the welcome screen. On a Free plan, a link can also be paused because another hub is already shared.
- **Email me every time someone opens it?** You get an alert on the **first** open of each share. Turn it on or off per share with the **Alerts** switch in [Analytics](/help/?article=analytics-engagement).
- **The link preview looks generic in Teams or Slack.** Previews use a branded card by design; personal demo titles are intentionally not leaked to chat apps before the viewer opens the link.

## Offline and events

- **No Wi-Fi at the venue.** In **Studio → Content**, open the hub card's menu and choose **Offline / USB bundle…** before you travel — it packages the app and your hub as a ZIP you can run from a laptop or USB stick. See [Present in the Demo Hub](/help/?article=present-demo-hub).
- **A video is missing in the offline bundle.** The bundle holds your hub's setup, not its media files. Copy the videos, images and PDFs in yourself; YouTube and Vimeo items always need internet.
- **The app shows offline notices.** Without a backend connection DemoStacker runs in offline mode from locally cached content. Signed-in features (library, sharing, analytics) need the connection back.

> [!NOTE]
> Still stuck? Every page of these docs has an **Edit on GitHub** link — file an issue or suggest a fix in the repository and the team will pick it up.
