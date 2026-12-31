---
slug: sharing-permissions
title: Sharing & permissions
section: present
order: 4
summary: One Share modal for colleagues, Teams, your whole company — and secure external links.
updated: 2026-12-31
---
Everything shareable in DemoStacker — demos, Stacks, hubs, even Library assets — goes through **one Share modal** with two tabs: **Colleagues** for people inside your organization, and **Leads & customers** for external links.

!video[What a shared Content Hub looks like to a customer](/docs/sharing-permissions/04-viewer-hub.mp4)

> [!NOTE]
> The sample hub shown in this clip uses Wikimedia Commons stock photos (CC BY / CC BY-SA). See [Sample content photo credits](/help/?article=sample-content-credits) for attribution.

![The Share modal, set up for leads and customers](/docs/sharing-permissions/share-dialog.png)

## Internal sharing

- Share with specific **colleagues**, whole **Teams**, or **everyone at your company**.
- Recipients get an in-app **notification bell** entry (and email), and find the content under **Shared with me** in their Library or global search.
- For hubs, choose whether each colleague **can view** or **can edit**. Remove someone at any time from **People with access**.
- Add a message to go with the invite.
- Sharing with everyone at your company gives access without sending notifications.
- Shared Library assets can be previewed and **saved to my library** as an independent copy.

## External links

:::steps
### Create the link
Turn on **Public share link** and copy it. Links use an unguessable token by default, or a **custom link** when you want a friendly URL.

### Protect it
Set **Link expires** to disable it after a date. Under **Require details to view**, ask viewers for nothing, their **email**, or their **name and email** before the content opens. You can also limit it to specific **email domains** (comma-separated, e.g. `acme.com`) — your own domain always has access too, but viewers are never shown it.

### Send it anywhere
Links unfurl with a branded preview card in Teams, Slack and LinkedIn. The viewer opens straight into a clean, branded player — no account needed — dressed by the demo's appearance settings: its theme colors, optional browser frame, share page background, and chosen player navigation (see the Style tab in [Create a Standard demo](/help/?article=create-standard-demo)).

### Embed it on a website
Copy the code under **Embed on a website** and paste it into any page.

### Turn it off
Switch **Public share link** off and the link stops working.
:::

> [!WARN]
> Viewers type their email address; DemoStacker does not check that they own it. Treat this as lead capture, not as a password, and don't rely on it to protect confidential content.

> [!NOTE]
> On a DemoStacker Cloud **Free trial** or **Free** plan, one hub can be shared externally (any number of links to that hub). Sharing a second hub prompts an upgrade — see [Free trial & plans](/help/?article=plans-and-trial).

Sharing for an event booth? Share a **Booth Mode hub** — its public link opens on the landing screen with your configured buttons (Stacks, the ROI Calculator, web links) in an always-visible navigation. See [Present in the Demo Hub](/help/?article=present-demo-hub).

## Who can do what

Sharing respects the [role model](/help/?article=org-admin-roles): Viewers consume what is shared with them, Creators share what they own, Admins govern the org. Row-level security enforces this server-side — a link only ever exposes what its owner explicitly shared.

> [!NOTE]
> Every external share starts reporting the moment it is opened, and viewers are asked before session replay records anything — first-open alerts land in your bell in real time, and the full picture lives in [Analytics & engagement](/help/?article=analytics-engagement).
