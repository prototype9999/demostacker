---
slug: sharing-permissions
title: Sharing & permissions
section: present
order: 4
summary: One Share modal for colleagues, Teams, your whole company — and secure external links.
updated: 2026-12-22
---
Everything shareable in DemoStacker — demos, Stacks, hubs, even Library assets — goes through **one Share modal** with two audiences: people inside your organization, and external links for prospects.

![The Share modal with internal and external options](/docs/sharing-permissions/share-dialog.png)

## Internal sharing

- Share with specific **colleagues**, whole **Teams**, or **everyone at your company**.
- Recipients get an in-app **notification bell** entry (and email), and find the content under **Shared with me** in their Library or global search.
- Shared Library assets can be previewed and **saved to my library** as an independent copy.

## External links

:::steps
### Create the link
External links use an unguessable token by default, or a **custom slug** when you want a friendly URL.

### Protect it
Optionally set an **expiry date** and require the viewer to **verify their email address** before the content opens — verification is the access control, so there are no shared passwords to leak. When an email gate is on, you can also restrict it to specific **allowed email domains** (comma-separated, e.g. `acme.com`) so only your prospect's team gets past the gate with a work address — your own domain always has access too, but viewers are never shown it.

### Send it anywhere
Links unfurl with a branded preview card in Teams, Slack and LinkedIn. The viewer opens straight into a clean, branded player — no account needed — dressed by the demo's appearance settings: its theme colors, optional browser frame, share page background, and chosen player navigation (see the Style tab in [Create a Standard demo](/help/?article=create-standard-demo)).
:::

> [!NOTE]
> On a DemoStacker Cloud **Free trial** or **Free** plan, one hub can be shared externally (any number of links to that hub). Sharing a second hub prompts an upgrade — see [Free trial & plans](/help/?article=plans-and-trial).

Sharing for an event booth? Share a **Booth Mode hub** — its public link opens on the landing screen with your configured buttons (Stacks, the ROI Calculator, web links) in an always-visible navigation. See [Present in the Demo Hub](/help/?article=present-demo-hub).

## Who can do what

Sharing respects the [role model](/help/?article=org-admin-roles): Viewers consume what is shared with them, Creators share what they own, Admins govern the org. Row-level security enforces this server-side — a link or a login only ever exposes what its owner explicitly shared.

> [!NOTE]
> Every external share starts reporting the moment it is opened, and viewers are asked before session replay records anything — first-open alerts land in your bell in real time, and the full picture lives in [Analytics & engagement](/help/?article=analytics-engagement).
