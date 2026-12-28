---
slug: roi-calculator
title: ROI Calculator
section: measure-manage
order: 3
summary: A guided wizard that estimates cloud-cost savings live with a prospect, exports a PDF and captures the lead.
updated: 2026-12-28
roles: presenter
---
The **ROI Calculator** turns a value conversation into numbers, live in the meeting. It estimates cloud-cost savings in three guided steps, then leaves the prospect with a branded report.

> [!NOTE]
> The Calculator is a per-organization feature. It has no tab in the top bar — add it as a landing button on a [Booth Mode hub](/help/?article=present-demo-hub) (where visitors can run it too), or open `/calculator` directly by URL when enabled for your org.

## Run it with a prospect

:::steps
### Company Profile {role=presenter}
Pick the segment — Starter, Growth or Enterprise — to load realistic defaults for that scale, tick the cloud platforms in play (Snowflake, Databricks, BigQuery, Azure Synapse, AWS Redshift…), and set the annual cloud spend on the slider.

### Workload Details
Tune the workload mix (BI vs AI), data-access rate and deflection assumptions. Results update as you adjust.

### Your ROI
Walk the prospect through the results — and hand them the report before they leave the room.
:::

## Reading the results

- A **Year-1 savings** headline with **Conservative / Base / Aggressive** scenario toggles, so you control how bold the story is.
- An **AI workload impact** breakdown and a **3-year projection** at selectable growth rates.
- A **cost of inaction** estimate for urgency.

> [!NOTE]
> The figures are estimates built from the inputs and built-in assumptions, not a quote. Agree on the inputs with the prospect before you share the report.

![The calculator results with scenario toggles](/docs/roi-calculator/calculator.png)

## The leave-behind

**Export PDF** produces a two-page branded savings report on the spot. When the prospect enters their contact details, the report is emailed to them automatically (with an optional CC to you), and the lead — inputs, outputs and contact — is captured for follow-up.

> [!WARN]
> If the email service is unreachable, the lead is still saved and you'll see a "Saved locally" notice — nothing typed in the meeting is lost.
