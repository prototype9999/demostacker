---
slug: present-demo-hub
title: Present in the Demo Hub & Booth Mode
section: present
order: 2
summary: Run the room from the kiosk-style hub — live, on a booth, or fully offline from a USB stick.
updated: 2026-07-14
roles: presenter
---
The **Demo Hub** is the viewer you present from. It plays every format in one place — Vimeo/YouTube video, interactive product tours (Storylane, MicroStrategy Library), inline PDFs, images and slides — organized by Topic, with a configurable **loop video** filling the screen whenever nothing is selected.

![The hub's attract screen; selecting a Topic swaps the stage to that content](/docs/present-demo-hub/hub.png)

## Presenting live

- Pick the Stack for the meeting; its Topics appear in the sidebar rail.
- Click any content item to play it full-stage; the loop video resumes when you go idle.
- Pause and **draw on top of anything** with [live annotation](/help/?article=live-annotation).
- Fullscreen is one click away in the top bar — the hub is designed to look good on a projector or booth screen.

## Booth Mode

**Booth Mode** publishes a Stack live and opens its hosted hub in one step — ideal for a trade-show booth or a kiosk. The muted loop video plays as the attract screen; a badge in the Content area shows which Stack is currently live on the booth. Visitors browse Topics themselves, or a presenter drives.

## Offline: the USB bundle

:::steps
### Generate the bundle {role=org-admin}
In the **Admin panel**, generate the **USB bundle** — a self-contained ZIP of the entire app and its content.

### Copy it to the machine
Unzip onto the booth laptop or a USB stick. No installation and no account needed on the machine.

### Open it in a browser
Open the bundled page in any modern browser. The full hub runs air-gapped — every asset is local, so it works with zero connectivity.
:::

> [!WARN]
> Generate the USB bundle **before** travelling: it snapshots content at build time and won't pick up later edits until you regenerate it.
