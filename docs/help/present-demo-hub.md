---
slug: present-demo-hub
title: Present in the Demo Hub & Booth Mode
section: present
order: 2
summary: Run the room from the kiosk-style hub — live, on a booth, or fully offline from a USB stick.
updated: 2026-08-30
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

## Presentation links (public booth mode)

The booth experience also travels as a **public link** — no login on the machine, and it works on visitors' own phones from a QR code. In the Share modal's external tab for a Stack, switch on **Presentation mode**: the link now opens on the **landing screen**, and the landing's buttons stay in an **always-visible navigation** on every page so visitors can always find their way back.

- **Landing buttons are yours to configure** — up to five, each with its own text. A button can open *this* Stack's player, **another of your Stacks** (say, one button for a videos Stack and one for walkthrough demos — each is frozen into the link just like the shared Stack itself), the **ROI Calculator**, or **any web page** (opens in a new tab). Reorder with the ↑ arrow; the first button is the highlighted call to action. Turning the mode on seeds the classic *Explore Demos* + *Calculate Your ROI* pair to start from.
- Stack pages use the guided player. Append `&booth=1` to the link on a kiosk display for the full booth treatment — welcome ribbon, idle reset back to the landing screen, and the email-me lead capture bar.
- The **ROI Calculator** target is available when your organization has it enabled. Visitors run their own estimate and email themselves the PDF report — you're CC'd on every send, and the lead lands in the link's [analytics](/help/?article=analytics-engagement).
- Deep-link a page directly with `&view=<button>` (`&view=demos` and `&view=roi` also work) — handy for separate QR codes per station.
- Presentation mode is a property of the link, so the same URL, expiry, and email-gate settings apply; flip the switch off and the link goes back to opening straight into the player.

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
