---
slug: sandbox-mode
title: Sandbox Mode (beta)
section: build-content
order: 3
summary: Capture a web page as a live, editable clone viewers can click through like the real app.
updated: 2026-12-28
roles: creator
---
**Sandbox Mode** captures a web page as a live, self-contained HTML clone: the page's structure is preserved, styles, fonts and images are inlined, and scripts are stripped. The result is real, editable HTML — not a screenshot — so it stays crisp at any zoom and can be personalized without engineering help.

## What you can do with a clone

- **Edit text and numbers in place** — rename the customer, adjust the metrics, localize the story. The **Edit text** tab makes any on-screen text editable.
- **Wire interactions** — from the **Interactions** tab, click an element and choose what it does: **In place (navigate)** switches the view like the real app, or **Overlay** opens content on top. Wired elements are listed in the right-hand panel, where you can remove them. Viewers see hover cues on wired elements.
- **Hide what shouldn't ship** — delete elements or blur sensitive regions before sharing.
- **Add more screens** — the **Add step** button opens the capture flow in the extension, so a multi-page flow becomes a multi-step sandbox.

![Editing a captured page in the Sandbox editor](/docs/sandbox-mode/sandbox-editor.png)

## Capture a page

:::steps
### Open the page in Chrome {role=creator}
Navigate to the screen you want. What is captured is exactly what is rendered — sign in and set up the state you want to show first.

### Capture with the extension
Open the [DemoStacker side panel](/help/?article=capture-extension), pick the **Sandbox** type, and capture. The clone lands in your demo, scripts stripped and assets inlined, firing zero external requests.

### Personalize and wire it up
Edit text, wire clicks between steps, and blur or delete anything sensitive. The demo title is edited inline; save when you're happy.
:::

> [!WARN]
> Regions drawn with `canvas` (charts, maps, some dashboards) cannot be captured as editable HTML — they come through as flat images. For canvas-heavy screens, record a clip and use [Video Mix](/help/?article=video-mix) instead.
