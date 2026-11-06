---
slug: roi-calculator
title: ROI Calculator
section: measure-manage
order: 3
summary: A generic savings wizard each company configures, then runs live with a prospect.
updated: 2026-11-06
roles: presenter
---
The **ROI Calculator** turns a value conversation into numbers. It estimates savings from an annual amount: the share of that amount your product can affect, times a savings rate, grown over three years. The labels, currency, segments, and rates belong to your company, so the page does not assume a particular product or industry.

> [!NOTE]
> The Calculator is a per-organization feature. It no longer has its own tab in the top bar — add it as a landing button on a [Booth Mode hub](/help/?article=present-demo-hub) (where visitors can run it too), or open `/calculator` directly by URL when enabled for your org.

## Set it up for your company

An org admin opens **Org Admin → ROI** (or **Configure** on the calculator) and sets:

- The page title, a one-line introduction, and the product name shown in the result.
- What the annual number means (for example “Annual software spend”) and the currency.
- Three segments, each with a name, a starting amount, and a slider range.
- The default addressable percent and savings percent, plus three growth rates the presenter can pick.
- The disclaimer printed on the page, the PDF, and the email.

Until someone saves, everyone in the org sees the built-in defaults. A public booth link that includes the ROI button uses the saved settings of the person who shared it.

## Run it with a prospect

:::steps
### Profile {role=presenter}
Pick a segment and set the annual amount on the slider.

### Assumptions
Adjust how much of that amount the product can affect, the savings rate, and the growth rate. The result updates from these numbers.

### Results
Show year-1 savings, switch between conservative, base, and aggressive, and walk the three-year total. Download a one-page PDF or email it to the prospect.
:::

## Reading the results

Year-1 savings are the annual amount, times the addressable percent, times the savings rate. Conservative multiplies that rate by 0.75. Aggressive multiplies it by 1.2. The rate never goes above 95%. Years 2 and 3 grow the year-1 figure by the selected growth rate.

## The leave-behind

**Download PDF** saves a one-page summary. **Email report** sends that summary to the address the prospect types, and stores the lead for follow-up. On a booth share, the share owner is copied.

> [!WARN]
> If the email service is unreachable, the report is not sent. Download the PDF and keep the conversation on the page.
