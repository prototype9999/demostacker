---
slug: cloud-billing
title: Cloud billing & subscriptions
section: measure-manage
order: 4
summary: How DemoStacker Cloud seat subscriptions work — monthly or yearly checkout, seats, cancel, and failed payments.
updated: 2026-12-01
roles: org-admin
---
DemoStacker **Cloud** bills by **seat**. Org admins start a subscription from the [pricing page](/pricing), then manage seats, payment methods, and cancellation in the Stripe Customer Portal from **Org Admin → Usage**.

> [!NOTE]
> Community Edition (self-host) has no Stripe checkout. This article applies to Cloud deployments only.

## Plans & intervals

- **Monthly** — recurring charge per seat each month.
- **Yearly** — recurring charge per seat each year (discounted vs twelve monthly payments when configured).
- Quantity = licensed seats for your organization (`seat_limit`).

:::steps
### Start checkout {role=org-admin}
Open `/pricing` while signed in as an org admin. Choose **Monthly** or **Yearly**, set the seat count, confirm your organization id, and continue to Stripe Checkout.

### Confirm payment {role=org-admin}
Complete payment in Stripe. After success, DemoStacker syncs your org: seat limit, subscription status, billing interval, and Cloud features such as AI Assist.

### Manage or cancel {role=org-admin}
In **Org Admin → Usage**, open **Manage billing**. The Customer Portal lets you change seat quantity, update the card, switch interval (when enabled in Stripe), or cancel.
:::

## Statuses you may see

- **Active / Trial** — subscription is entitled; paid Cloud features stay on.
- **Past due** — a renewal payment failed; update the card in the portal. Seats remain until the subscription is canceled or deleted.
- **Canceled / none** — no active paid plan; use **Subscribe to Cloud** on the Usage tab to start again.

> [!WARN]
> Lowering seats in the portal does not automatically disable members. If you are over the new limit, disable or remove members in Org Admin so login seat checks pass.

## Related

- [Org admin & roles](/help/?article=org-admin-roles) — who can manage billing.
- Self-host setup stays in `docs/self-hosting.md` in the repository (Community Edition).
