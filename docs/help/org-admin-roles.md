---
slug: org-admin-roles
title: Org admin & roles
section: measure-manage
order: 2
summary: Company-code signup, the Viewer/Creator/Admin model, and the Org Admin console.
updated: 2026-12-11
roles: org-admin
---
Every DemoStacker user belongs to an **Organization**. Signup with your company code lands people in the right workspace automatically, and a three-tier role model keeps permissions simple.

## The role model

- **Viewer** — present and watch: the Demo Hub, shared content and Stacks.
- **Creator** — everything Viewers do, plus author demos, manage a Library, build hubs and share.
- **Admin** — everything Creators do, plus the Org Admin console: members, seats, teams and org-wide settings.

Roles are set by admins and locked on the profile — users see their real role on the Account page but cannot change it themselves. Sensitive changes are enforced server-side, not just hidden in the UI.

![The Org Admin console's Members tab](/docs/org-admin-roles/org-admin.png)

## The Org Admin console

:::steps
### Manage members {role=org-admin}
Invite by email or share the company code. The Members tab shows the roster with roles and seats; removal is a reversible **disable/enable**, so no work is ever destroyed by an offboarding.

### Approve requests to join {role=org-admin}
On DemoStacker Cloud, colleagues who sign up with your company's email domain can ask to join instead of starting their own workspace. You get a notification in the bell, and a **Requests to join** list appears at the top of the Members tab. **Approve** adds the person as a Viewer (within your seat limit); **Decline** lets them start their own workspace instead. Only requests from confirmed email addresses are shown.

### Organize Teams {role=org-admin}
Create **Teams** (org-shared groups) that anyone can share content to in one step — regional teams, product pods, partner desks.

### Review security and usage {role=org-admin}
The **SSO & Security** tab covers org-level controls. The **Usage** tab shows seat usage plus each member's demos delivered — unique external viewer sessions on their share links — with average viewing time and engagement over the last 30 days. Tabs support deep links, so you can bookmark the exact view you audit weekly.

### Enable optional features {role=org-admin}
Some surfaces are per-organization features — the [ROI Calculator](/help/?article=roi-calculator) tab and the [Org Library](/help/?article=certify-content) certification workflow appear only for orgs that have them enabled.
:::

## Seats and billing on DemoStacker Cloud

On DemoStacker Cloud, seats are billed per member per month through Stripe. Only an org admin can start or change the subscription.

:::steps
### Choose your seats {role=org-admin}
Choose **Upgrade** in the top bar (or go to [Checkout](/checkout/)) and pick a seat count. If you're signed out, you'll sign in first and come straight back. Plan details are on [the DemoStacker website](https://www.demostacker.com/pricing/).

### Check out {role=org-admin}
The checkout page picks up your organization automatically. Confirm the seats and billing email, then pay on Stripe's secure page. Your seat limit and Cloud features update within a minute.

### Change seats later {role=org-admin}
Return to the checkout page and choose **Manage billing** to open the Stripe billing portal, where you can change seats, update your card or download invoices.
:::

> [!NOTE]
> Self-hosted Community Edition has no billing: admins set the seat limit directly in the Org Admin console, and `0` means unlimited.

> [!NOTE]
> Wondering what the platform enforces under the hood? The repository's README has a **Platform security** section written for IT and procurement reviews — authentication, row-level security, sharing controls and the capture extension's privacy model.
