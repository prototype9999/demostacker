---
slug: capture-extension
title: Capture with the Chrome extension
section: build-content
order: 4
summary: A side-panel extension that captures screens, clips and page clones straight into DemoStacker.
updated: 2026-07-14
roles: creator
---
The DemoStacker capture extension is a Chrome (Manifest V3) side panel that captures content from any web app straight into your account: full-page screens for Standard demos, real video and screenshots for Video Mix, and live page clones for Sandbox Mode.

## Set it up

:::steps
### Install from the Chrome Web Store
Install **DemoStacker** from the Chrome Web Store (the install link is also on the New Demo screen). Pin it and click the toolbar icon — the panel docks to the side and stays open while you browse.

### Connect your account
Choose **Connect DemoStacker**. A DemoStacker tab opens, you approve the connection, and a short-lived, refreshable authorization token is handed to the extension. No password ever touches the extension.

### Choose where captures go
In the panel, pick the demo type (**Standard / Video / Sandbox**) and either start a **new demo** or **add to an existing** one from the list.
:::

![The extension side panel connected and ready to capture](/docs/capture-extension/panel.png)

## Recording video

In video mode the panel becomes a recording control room: a live elapsed timer, a lap-style **Capture clip** button (each press ends the current clip and starts the next), an instant **Capture screenshot** button, and a live chronological list of everything captured. On stop, the recording uploads with per-clip poster frames and opens directly in the [Video Mix editor](/help/?article=video-mix). Failed uploads can be retried — the recording is kept until it is stored.

## Privacy, by design

- Captures happen **only on an explicit click** — nothing is collected in the background, ever.
- The extension requests the minimum permissions and reads **no browsing history or cookies**.
- Uploads go **only to your own account**, protected by row-level security; page clones fire zero external requests.

> [!NOTE]
> If a capture fails with an authorization error, open the panel and **Connect DemoStacker** again — see [Troubleshooting](/help/?article=troubleshooting-faq).
