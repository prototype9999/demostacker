---
slug: capture-extension
title: Capture with the Chrome extension
section: build-content
order: 4
summary: A side-panel extension that captures screens, clips and page clones straight into DemoStacker.
updated: 2026-12-28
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

![The side panel during a recording session, next to the page being captured](/docs/capture-extension/panel.png)

## Recording a session

For Standard and Sandbox demos, the side panel is the whole recording UI — nothing is drawn on the page itself, so no control can ever appear inside a capture. Start a session, click through your app, and grab each screen with the **Capture screen** button; the panel shows live capture and upload progress, any capture notes, and the growing list of screens. **Stop & review** ends the session.

- **Shift+C** captures a screenshot from the keyboard — press it while a session is recording, on the page or with the panel focused. The capture buttons in the panel carry the keycap as a reminder.
- Use it for hover states: open the tooltip, menu, or cursor-dependent label you want in the shot, then press **Shift+C** *without moving the mouse* — moving to a button would dismiss exactly the state you are trying to capture.
- Prefer a different key? A browser-wide capture shortcut (default **Alt+Shift+C**) triggers the same capture and can be remapped to any combination at `chrome://extensions/shortcuts`.
- Both shortcuts are ignored while you type in a form field, and do nothing outside a recording session.

> [!NOTE]
> Long pages are captured by scrolling and stitching, so a hover state survives best when the element is in the first visible screenful.

## Recording video

In video mode the panel becomes a recording control room: a live elapsed timer, a lap-style **Capture clip** button (each press ends the current clip and starts the next), an instant **Capture screenshot** button, and a live chronological list of everything captured. **Shift+C** works here too — it grabs a still frame of the recording without moving the mouse. On stop, the recording uploads with per-clip poster frames and opens directly in the [Video Mix editor](/help/?article=video-mix). Failed uploads can be retried — the recording is kept until it is stored.

## Privacy, by design

- Captures happen **only on an explicit action** — a capture button in the panel or the **Shift+C** shortcut during a session you started. Nothing is collected in the background, ever.
- The extension requests the minimum permissions and reads **no browsing history or cookies**.
- Uploads go **only to your own account**, protected by row-level security; page clones fire zero external requests.

> [!NOTE]
> If a capture fails with an authorization error, open the panel and **Connect DemoStacker** again — see [Troubleshooting](/help/?article=troubleshooting-faq). Capture keys are also listed in [Keyboard shortcuts](/help/?article=keyboard-shortcuts).
