# DemoHub — Cloud Savings Calculator Integration Spec

> **Purpose:** This document provides everything needed to replicate the DemoStacker Cloud Savings Calculator as a component inside the DemoHub application. It covers architecture, data model, calculation logic, UI structure, and design system — all extracted from the production HTML app and its internal field guide.

---

## 1. What the Calculator Does

The calculator is a **live, interactive ROI tool** that quantifies cloud cost savings from a semantic-layer caching product. A user inputs their cloud environment profile and the tool instantly produces a defensible savings number with supporting breakdowns.

**Scope boundary:** The calculator estimates savings on the **data access / query layer only** — BI tools, dashboards, AI agents, and applications querying a warehouse. It does **not** model ETL pipelines, data ingestion, or data movement costs.

### Core Value Proposition

1. Translates a customer's cloud environment into a concrete savings number in under two minutes.
2. Produces a Year 1 headline number, a 3-year cumulative projection, and multiple supporting panels.
3. Supports Conservative / Base / Aggressive scenario toggling for different stakeholder audiences.
4. Exports a 2-page PDF and supports lead capture with localStorage persistence.

---

## 2. Architecture Overview

The production app is a **single-file HTML application** (~1,500 lines) with:

- **Inline CSS** (~400 lines) — dark theme, CSS custom properties, fully responsive grid layout.
- **Inline HTML** (~360 lines) — two-column layout: inputs (left), outputs (right).
- **Inline JS** (~760 lines) — all calculation, state management, PDF generation, and lead persistence.
- **External dependency:** `jspdf` via CDN (`https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js`).
- **Font:** Google Fonts — `DM Sans` (body) + `DM Serif Display` (numbers/headings).

### State Model

All state is held in module-level variables (no framework):

```
currentSize       : 'small' | 'medium' | 'large'
selectedPlatforms : Set<string>  — e.g. {'snowflake', 'databricks'}
sensitivityMode   : 'conservative' | 'base' | 'aggressive'
growthRate         : 15 | 25 | 35  (percent)
snap               : {} — last-calculated snapshot of all derived values
leads              : [] — array of saved lead objects (persisted to localStorage)
```

Slider values are read directly from DOM on each `recalculate()` call:
- `spendSlider` — annual cloud platform spend ($)
- `workloadSlider` — AI workload % (0–100)
- `consumptionSlider` — % of spend from data access workloads (10–70)
- `deflectionSlider` — base deflection rate (10–95%)

---

## 3. Data Model — Segments & Constants

### 3.1 Customer Segments

| Key | Label | Spend Range | Spend Default | Data Access % | Base Deflection | Avg Total Queries | Avg Live Queries |
|-----|-------|-------------|---------------|---------------|-----------------|-------------------|------------------|
| `small` | Starter | $100K–$1M | $500K | 25% | 50% | 227,167 | 174,563 |
| `medium` | Growth | $1M–$10M | $5M | 37.5% | 65% | 3,119,473 | 1,815,574 |
| `large` | Enterprise | $10M–$50M | $20M | 50% | 80% | 46,193,753 | 21,723,419 |

**Default workload mix for all segments:** 70% BI / 30% AI.

### 3.2 Platform Modifiers

Platforms available for selection (multi-select, at least one required):

| Platform | Key | Spend Modifier |
|----------|-----|----------------|
| Snowflake | `snowflake` | 1.0 |
| Databricks | `databricks` | 1.0 |
| BigQuery | `bigquery` | 0.85 |
| Azure Synapse | `synapse` | 0.8 |
| AWS Redshift | `redshift` | 0.9 |
| Other | `other` | 0.8 |

**Multi-platform count multiplier** (applied to the default spend slider position):

| # Platforms | Multiplier |
|-------------|------------|
| 1 | 1.0x |
| 2 | 1.6x |
| 3+ | 2.2x |

### 3.3 Sensitivity / Scenario Multipliers

Applied to the **effective deflection rate** after the AI bonus:

| Scenario | Multiplier | Use Case |
|----------|------------|----------|
| Conservative | 0.75x | CFO audience, early-stage, no technical validation |
| Base | 1.0x | Standard discovery, most exec conversations |
| Aggressive | 1.2x | AI-heavy workloads confirmed, technical deep-dive |

### 3.4 Growth Rate Options

Selectable: **15%**, **25%** (default), **35%** — used for 3-year projections.

---

## 4. Calculation Engine — Complete Formulas

### 4.1 Core Savings Formula

```
Annual Savings = Cloud Spend × Data Access % × Effective Deflection Rate
```

### 4.2 AI Workload Deflection Bonus

AI agents re-query warehouses on every run with no awareness of cached results, creating high query repetition.

```
aiBonus = (aiPct / 100) × 0.15
```

This scales linearly: 0% AI → +0pp, 30% AI → +4.5pp, 50% AI → +7.5pp, 100% AI → +15pp maximum.

### 4.3 Effective Deflection Rate

```
rawDeflection = min(0.95, baseDeflectionRate + aiBonus)
effectiveDeflection = min(0.95, rawDeflection × scenarioMultiplier)
```

The 95% hard cap exists because some queries always need fresh data.

### 4.4 Derived Metrics

```javascript
consumption     = spend × consumptionPct
savings         = consumption × effectiveDeflection
spendAfter      = consumption × (1 - effectiveDeflection)
pctBillSaved    = (savings / spend) × 100

// Query estimates (scaled from segment benchmarks)
ratio           = spend / segmentSpendMid
totalQueries    = segment.avgTotal × ratio
liveQueries     = segment.avgLive × ratio
deflectedQ      = totalQueries × effectiveDeflection
liveAfterQ      = liveQueries × (1 - effectiveDeflection)
cpqBefore       = consumption / liveQueries
cpqAfter        = cpqBefore × (1 - effectiveDeflection)
```

### 4.5 Confidence Band

```javascript
conservativeSavings = consumption × min(0.95, baseDeflRate × 0.75)
aggressiveSavings   = consumption × min(0.95, (baseDeflRate + aiBonus) × 1.2)
confLow  = min(conservativeSavings, aggressiveSavings)
confHigh = max(conservativeSavings, aggressiveSavings)
```

### 4.6 3-Year Projection

```javascript
yr1 = savings
yr2 = yr1 × (1 + growthRate/100)
yr3 = yr2 × (1 + growthRate/100)
total3yr = yr1 + yr2 + yr3
```

### 4.7 AI Impact Panel

```javascript
aiSpendNow = consumption × (aiPct / 100)
aiSpendYr3 = aiSpendNow × (1 + growthRate/100)²
```

### 4.8 Variable → Predictable Panel

```javascript
consumptionYr3 = consumption × (1 + growthRate/100)²  // without DemoStacker
afterYr3       = spendAfter × (1 + growthRate/100)²   // with DemoStacker
```

### 4.9 Cost of Inaction

```javascript
inactionYr1 = spend
inactionYr2 = spend × (1 + growthRate/100)
inactionYr3 = spend × (1 + growthRate/100)²
```

---

## 5. UI Structure & Layout

### 5.1 Page Skeleton

```
┌─────────────────────────────────────────────────┐
│ NAV — logo, badge, "Saved Leads" button         │
├─────────────────────────────────────────────────┤
│ HERO — headline, subtitle, fleet stats          │
├────────────────────┬────────────────────────────┤
│ LEFT: INPUTS       │ RIGHT: OUTPUTS             │
│                    │                            │
│ • Contact Info     │ • Scenario pill bar        │
│ • Step 1: Size     │ • Platform insight         │
│ • Step 2: Platform │ • Savings hero card        │
│ • Step 3: Spend    │ • AI Workload Impact       │
│ • Advanced:        │ • Variable → Predictable   │
│   - Workload mix   │ • Query Distribution       │
│   - Access %       │ • Cost of Inaction         │
│   - Deflection     │ • 3-Year Projection        │
│                    │ • Save Lead / Export PDF    │
├────────────────────┴────────────────────────────┤
│ FOOTNOTE — disclaimers & sources                │
└─────────────────────────────────────────────────┘
```

### 5.2 Input Components

1. **Contact Info Card** — Name, Email, Company text fields (enables Save Lead button).
2. **Step 1 — Company Size** — 3-button T-shirt selector (Starter / Growth / Enterprise). Each sets segment defaults.
3. **Step 2 — Cloud Platforms** — 6-button multi-select grid. Each has an SVG icon. At least one must be selected. Multi-platform selections nudge the spend slider and show a summary note.
4. **Step 3 — Cloud Spend** — Range slider with dynamic min/max based on segment. Shows formatted value and benchmark note.
5. **Advanced Settings:**
   - **Workload Mix** — Slider from 0% (pure BI) to 100% (pure AI). Updates BI/AI split display.
   - **Data Access %** — Slider 10–70%. Represents query-driven portion of spend.
   - **Deflection Rate** — Slider 10–95%. Base rate before AI bonus and scenario multiplier.

### 5.3 Output Components

1. **Scenario Bar** — Three pill buttons: Conservative / Base / Aggressive.
2. **Platform Insight** — Contextual message based on selected platform(s).
3. **Savings Hero Card** — The primary output. Shows:
   - Year 1 savings (large orange number)
   - Segment badge
   - Workload split badge (BI% / AI%)
   - Deflection boost chip (+Xpp from AI mix)
   - Confidence range (conservative to aggressive)
   - 4 metric boxes: % Bill Saved, Cloud Spend, Queries Deflected, Cost Per Query
4. **AI Workload Impact** — Split bar visualization, AI spend today vs Year 3, trajectory row, narrative copy.
5. **Variable → Predictable** — Two-column before/after: consumption, cost model, Year 3 projection.
6. **Query Distribution** — Two horizontal bars: Cache % (orange) vs Live % (red). Plus Before/After table.
7. **Cost of Inaction** — Year 1/2/3 total cloud spend with no intervention.
8. **3-Year Projection** — Horizontal bar chart for Year 1/2/3 savings. Growth rate toggle (15/25/35%). Total savings callout.
9. **Action Buttons** — Save Lead (disabled until contact filled), Export PDF.

---

## 6. Design System

### 6.1 CSS Custom Properties

```css
:root {
  --black: #0a0a0a;
  --white: #fff;
  --orange: #FA660F;
  --orange-light: #ff8c42;
  --orange-dim: rgba(250, 102, 15, 0.12);
  --orange-dim2: rgba(250, 102, 15, 0.06);
  --gray-200: #e8e8e8;
  --gray-400: #999;
  --gray-600: #555;
  --card-bg: #111;
  --card-border: #1e1e1e;
  --success: #22c55e;
}
```

### 6.2 Typography

| Element | Font | Weight | Size |
|---------|------|--------|------|
| Body text | DM Sans | 400 | 16px base |
| Card titles | DM Sans | 600 | 12px, uppercase, letterspaced |
| Slider labels | DM Sans | 500 | 14px |
| Slider values | DM Serif Display | — | 22px |
| Hero headline | DM Serif Display | — | clamp(34px, 4.5vw, 58px) |
| Savings amount | DM Serif Display | — | clamp(32px, 3.5vw, 52px) |
| Metric values | DM Serif Display | — | clamp(15px, 1.6vw, 20px) |

### 6.3 Core UI Patterns

- **Cards:** `bg: #111`, `border: 1px solid #1e1e1e`, `border-radius: 18px`, orange gradient top-border pseudo-element.
- **Buttons (T-shirt / Platform):** `bg: #161616`, `border: 1.5px solid #252525`, `border-radius: 14px`. Active: orange border + orange dim background + checkmark.
- **Sliders:** Webkit styled, `height: 5px`, track `#2a2a2a`, thumb orange circle with glow.
- **Pill buttons:** `border-radius: 100px`, same active treatment as above.
- **Animations:** `.counting` class triggers a CSS scale pulse on value changes.

### 6.4 Two-Column Grid

```css
.main {
  max-width: 1400px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 24px;
}
```

---

## 7. Key Features to Replicate

### 7.1 Lead Capture & Persistence

- Leads stored in `localStorage` under key `demostacker_leads_v1`.
- Each lead captures: contact info, all inputs, all calculated outputs, timestamp.
- Slide-out panel (right side, 480px) shows saved leads.
- Click a lead to restore all calculator state.
- CSV export of all leads.

### 7.2 PDF Export (2-page, jsPDF)

**Page 1 — Savings Report:**
- Dark header with logo + date + company
- Contact strip with segment/platform summary
- Large orange savings hero block
- 4 metric boxes
- 3-year bar chart with growth rate
- Query distribution horizontal bars
- Before vs After comparison table

**Page 2 — Next Steps:**
- Intro paragraph
- Goal callout box (adapts for AI-heavy workloads)
- 3 step cards (Quantify Cost → Find Candidates → Define POV)
- 4 suggested next actions (content adapts based on AI mix)
- Bottom savings callout block

### 7.3 Dynamic Copy

Multiple text elements change based on AI workload percentage:
- **< 20% AI:** "Workload is mostly BI today" messaging.
- **20–49% AI:** "BI is predictable, AI is not" messaging.
- **50%+ AI:** "Workload is AI-majority" messaging, urgency framing.

Platform-specific insight messages display based on which platforms are selected.

### 7.4 Formatting Helpers

```javascript
function fmt$(n) {
  if (n >= 1_000_000) return '$' + (n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1) + 'M';
  if (n >= 1_000) return '$' + Math.round(n / 1_000) + 'K';
  return '$' + n.toFixed(0);
}

function fmtQ(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return Math.round(n / 1_000) + 'K';
  return n.toFixed(0);
}
```

---

## 8. Benchmark Data Sources

For credibility when discussing with customers:

- **Deflection rates:** Built-in default assumptions per segment, adjustable in the calculator. Not measured customer data.
- **Growth rates:** Snowflake Q3 FY26 (27% YoY), Databricks Series L (55% YoY), IDC cloud data management CAGR (28%), Gartner enterprise cloud spend (25–35% through 2027).
- **Multi-platform multipliers:** Reflect expanded workload scope when multiple warehouses execute redundant queries independently.

---

## 9. DemoHub Adaptation Notes

When integrating this calculator into DemoHub:

1. **Rebrand:** Replace all "DemoStacker" / "DemoStacker" references with configurable branding. The field guide calls out specific logo assets (base64-encoded PNGs in the HTML) — replace with DemoHub's branding system.
2. **Component extraction:** The single-file HTML can be decomposed into a component tree (React recommended based on DemoHub's likely stack). Key components: `SegmentSelector`, `PlatformGrid`, `SpendSlider`, `WorkloadMix`, `ScenarioBar`, `SavingsHero`, `AIImpactPanel`, `ProjectionChart`, `LeadsPanel`.
3. **State management:** Move from module-level vars to React state / context, or a lightweight store.
4. **Persistence:** Replace raw localStorage with DemoHub's persistence layer if available.
5. **PDF export:** Keep jsPDF or switch to a server-side PDF generation if DemoHub has that infrastructure.
6. **Theming:** The dark theme with orange accent is hardcoded — extract to a theme config if DemoHub supports light/dark modes.
7. **Original source files:** The complete HTML source (`sample_calculator.html`, ~194KB) and the field guide (`calculator field guide (private)`) are available as reference. The HTML is fully self-contained and can be opened in any browser to see the live calculator.

---

## 10. Glossary

| Term | Meaning |
|------|---------|
| Semantic Layer | Centralized business logic layer between warehouse and consumers. Defines metrics once, serves everywhere. |
| Query Deflection | Serving a query from cache instead of the warehouse. Deflected queries cost nothing. |
| Cache Hit Rate | Same as deflection rate — % of queries answered from cache. |
| Consumption Cost | Portion of cloud spend driven by query execution. |
| Data Access Workloads | Queries from BI tools, AI agents, applications, and APIs. Distinct from ETL/ingestion/storage. |
| AI Agent Query | Query fired by an automated AI pipeline. Re-queries every run with no cache awareness. |
| Deflection Boost | Extra deflection percentage points from AI workload mix. Up to +15pp at 100% AI. |
| 3-Year Cumulative Savings | Sum of Year 1–3 savings at selected growth rate. The formal business case number. |
