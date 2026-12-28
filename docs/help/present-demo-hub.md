---
slug: present-demo-hub
title: Present in the Demo Hub & Booth Mode
section: present
order: 2
summary: Run the room from the kiosk-style hub — live, on a booth, or fully offline from a USB stick.
updated: 2026-12-28
roles: presenter
---
The **Demo Hub** is the viewer you present from. It plays every format in one place — your demos, Vimeo/YouTube video, embedded product tours, inline PDFs, images and slides — organized by Topic. Open it from **Booth View** in the top bar.

![A Stack open in the booth player, with its Topics on the right](/docs/present-demo-hub/hub.png)

## Presenting live

- Put the hub for the meeting live on the Booth View from its card menu; its Topics appear in the sidebar rail.
- Click any content item to play it full-stage.
- **Play Loop** repeats the current video until you press it again; **Reset** clears the stage for the next conversation.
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

- Visitors at the booth get the landing, tap a button into a Stack, and in kiosk fullscreen the screen returns to the landing after two minutes without a touch.
- Existing booth-enabled Stacks from before Booth Mode hubs keep playing on the Booth View until a booth hub takes over; their card menu still offers **Remove from booth**.

## Share the booth publicly

A booth hub shares like any other hub — one **public link** from the Share modal, no special mode. The link opens on the landing with the same always-visible navigation; the Stacks travel frozen inside the link, so organisers and visitors need no account.

- The maximize icon at the top right of the shared page is the same **kiosk-fullscreen toggle** as the Booth View: one tap takes the screen fullscreen with idle reset engaged, no URL editing needed.
- Append `&booth=1` on a kiosk display for the always-on unattended treatment — idle reset back to the landing screen even outside fullscreen.
- The **ROI Calculator** works for anonymous visitors: they run their own estimate and email themselves the PDF report — you're CC'd on every send, and the lead lands in the link's [analytics](/help/?article=analytics-engagement).
- Deep-link a page with `&view=<button>` — handy for separate QR codes per station.
- Expiry, viewer details and custom links apply exactly as on any [external link](/help/?article=sharing-permissions).
- Sharing with **colleagues** works too: recipients preview the booth with its Stacks playable from the Shared tab, and **Duplicate to my hubs** copies the booth *and* its Stacks into their own workspace.

## Offline: the USB bundle

A Booth Mode hub's card menu offers the same **USB bundle** as Stacks — and a booth bundle carries the whole experience: the landing (your text and buttons) plus every Stack the buttons point at. The double-click `offline.html` shows the landing with the pill navigation; the server-based launch additionally runs the ROI Calculator fully offline (only its email report needs internet). Web-link buttons work whenever the machine happens to be online, and media files are added by hand, as described below.

:::steps
### Download the bundle {role=creator}
In **Studio → Content**, open the hub card's "⋮" menu, choose **Offline / USB bundle…** and press **Download USB Bundle**. You get a ZIP with the app and this hub's setup. Opening this window also makes the hub your active booth content.

### Add your media files
Unzip it and copy your files into `demostacker/videos/`, `demostacker/images/` and `demostacker/pdfs/`. If you plan to use `offline.html`, put the same folders next to that file as well.

### Open it on the event machine {role=presenter}
Double-click `offline.html` — nothing to install and no account needed. For the full app, including the ROI Calculator, run `start-windows.bat` (needs Node.js) or `start-mac.sh` (needs Python 3).
:::

> [!NOTE]
> YouTube, Vimeo and other web content still needs internet. For a venue without Wi-Fi, use local files instead and test the bundle with your connection switched off.

> [!WARN]
> Download the USB bundle **before** travelling: it is a snapshot and won't pick up later edits until you download it again.
