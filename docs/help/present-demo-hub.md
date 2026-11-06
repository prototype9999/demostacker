---
slug: present-demo-hub
title: Present in the Demo Hub & Booth Mode
section: present
order: 2
summary: Run the room from the kiosk-style hub — live, on a booth, or fully offline from a USB stick.
updated: 2026-11-06
roles: presenter
---
The **Demo Hub** is the viewer you present from. It plays every format in one place — Vimeo/YouTube video, interactive product tours (such as Storylane) and other embedded web apps, inline PDFs, images and slides — organized by Topic, with a configurable **loop video** filling the screen whenever nothing is selected.

![The hub's attract screen; selecting a Topic swaps the stage to that content](/docs/present-demo-hub/hub.png)

## Presenting live

- Pick the Stack for the meeting; its Topics appear in the sidebar rail.
- Click any content item to play it full-stage; the loop video resumes when you go idle.
- Pause and **draw on top of anything** with [live annotation](/help/?article=live-annotation).
- Fullscreen is one click away in the top bar — the hub is designed to look good on a projector or booth screen.

## Booth Mode hubs

**Booth Mode** is its own hub layout — the third card when you create a hub. A booth hub is the full event experience: a **landing (attract) screen** with your own text and buttons, each button opening one of your **Stacks** in the classic booth player (topic rail, full-stage viewer, [live annotation](/help/?article=live-annotation), loop), the **ROI Calculator**, or a **web link**. A **Landing** pill plus one pill per button stay visible on every page, so visitors always find their way back.

:::steps
### Design the landing {role=creator}
Everything edits in place on the canvas: click the headline, tagline or a button to rewrite it, hover a button for the reorder and remove controls, and add one with the dashed **+** tile — up to five, the first is the highlighted call to action. The **Landing** panel lists the same buttons if you prefer a form, and the **Brand** panel sets the accent, logo and typeface.

### Point the buttons at content
Select a button and use the toolbar's link icon to pick what it opens: one of your Stacks (build those first — a videos Stack next to a walkthrough Stack works great), the ROI Calculator (when your organization has it enabled), or any web page in a new tab. Editing a Stack updates the booth automatically.

### Put it on the Booth View {role=presenter}
Flip **Live on Booth View** in the Landing panel (or the card menu's **Put on Booth View**). One hub is live at a time — enabling replaces whatever held the booth before. The **Booth View** tab in the top bar now opens your booth; a toggle in the same panel shows or hides that tab in *your* menu.
:::

- Visitors at the booth get the landing, tap a button into a Stack, and the kiosk-fullscreen toggle plus idle reset keep an unattended screen presentable.
- Existing booth-enabled Stacks from before Booth Mode hubs keep playing on the Booth View until a booth hub takes over; their card menu still offers **Remove from booth**.

## Share the booth publicly

A booth hub shares like any other hub — one **public link** from the Share modal, no special mode. The link opens on the landing with the same always-visible navigation; the Stacks travel frozen inside the link, so organisers and visitors need no account.

- The maximize icon at the top right of the shared page is the same **kiosk-fullscreen toggle** as the Booth View: one tap takes the screen fullscreen with idle reset engaged, no URL editing needed.
- Append `&booth=1` on a kiosk display for the always-on unattended treatment — idle reset back to the landing screen even outside fullscreen.
- The **ROI Calculator** works for anonymous visitors: they run their own estimate and email themselves the PDF report — you're CC'd on every send, and the lead lands in the link's [analytics](/help/?article=analytics-engagement).
- Deep-link a page with `&view=<button>` — handy for separate QR codes per station.
- Expiry, email gates and custom slugs apply exactly as on any [external link](/help/?article=sharing-permissions).
- Sharing with **colleagues** works too: recipients preview the booth with its Stacks playable from the Shared tab, and **Duplicate to my hubs** copies the booth *and* its Stacks into their own workspace.

## Offline: the USB bundle

A Booth Mode hub's card menu offers the same **USB bundle** as Stacks — and a booth bundle carries the whole experience: the landing (your text and buttons) plus every Stack the buttons point at. The double-click `offline.html` shows the landing with the pill navigation; the server-based launch additionally runs the ROI Calculator fully offline (only its email report needs internet). Web-link buttons work whenever the machine happens to be online, and video files still go into the bundle's `videos/` folder as described in its README.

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
