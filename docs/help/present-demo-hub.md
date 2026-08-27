---
slug: present-demo-hub
title: Present in the Demo Hub & Booth Mode
section: present
order: 2
summary: Run the room from the kiosk-style hub — live, on a booth, or fully offline from a USB stick.
updated: 2026-08-27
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

**Booth Mode** puts one Stack live on the Booth View — ideal for a trade-show booth or a kiosk. Visitors browse Topics themselves, or a presenter drives. Only one Stack can be on the booth at a time, so making a Stack the booth replaces whichever Stack held it before.

- **Turn it on** from the Stack editor's toolbar **Booth** toggle, or from the Stack card's menu with **Use as booth stack…** — a confirmation spells out what changes. An **On booth** badge then marks the Stack in the Content area, and its content replaces what the Booth View shows.
- New Stacks can claim the booth at creation: flip **Booth mode** on when choosing the layout.
- Edits to the booth Stack save through to the Booth View automatically — no republish step.
- **Turn it off** with the same toggle or the card menu's **Remove from booth**, and the Booth View falls back to its default content.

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
