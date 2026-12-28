---
slug: self-hosting
title: Self-hosting & Community Edition
section: measure-manage
order: 4
summary: Run DemoStacker on your own servers, and how that differs from DemoStacker Cloud.
updated: 2026-12-28
roles: org-admin
---
DemoStacker **Community Edition** is open source under the Apache 2.0 license. You can run it yourself at no software cost. **DemoStacker Cloud** is the same product, hosted and maintained for you, with a few paid extras.

## Community or Cloud?

- **Hosting** — you run Community Edition on your own infrastructure. We run Cloud.
- **Price** — Community Edition has no license fee and no plan limits. Cloud is billed per seat; see [pricing](https://www.demostacker.com/pricing/).
- **AI Assist** — Cloud only. Its buttons stay hidden in Community Edition.
- **Seats** — in Community Edition, whoever runs the install sets a seat limit for each organization in the `/admin` console. `0` means unlimited.

Demos, hubs, sharing, analytics and the USB bundle work in both.

## Ways to run it

- **Offline mode** — the quickest way to try it. Start the app without connecting a database and it keeps everything in your browser. There are no accounts, sharing or analytics.
- **Full install** — connect your own Supabase project for accounts, storage, sharing and analytics, and host the app on Vercel or any Node.js server.
- **Docker** — the same full install, started from the included Docker setup.

> [!NOTE]
> Emails such as invites and ROI reports need an email service key (Resend) on your Supabase project.

## Set it up

Step-by-step instructions, with every command and setting, are in the [self-hosting guide on GitHub](https://github.com/prototype9999/demostacker/blob/main/docs/self-hosting.md).

> [!WARN]
> With a self-hosted install, updates, backups and security are your responsibility.
