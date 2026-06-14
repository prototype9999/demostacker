# DemoStacker — Design System

The visual language used across the app. **Colours, type, radii, shadows, and
components are driven by CSS custom properties (tokens) defined in
[`app/globals.css`](../app/globals.css).** Default theme is **light**; dark is
opt-in (toggle persists to `localStorage` via `lib/use-theme.ts`).

> **Rule:** style with tokens, never hardcoded hex. The only sanctioned literal
> brand colours are `#FA7A05` (orange) and `#14213D` (navy), already referenced
> by a few components and the Tailwind `brand.*` palette.

---

## Palette tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#FFFFFF` | `#060A12` | App canvas (white in light) |
| `--surface` | `rgba(0,0,0,.04)` | `rgba(255,255,255,.03)` | **Default card/tile** — faint grey on the white canvas (KPI tiles, secondary cards); also control tracks/hovers |
| `--surface-hover` | `rgba(0,0,0,.08)` | `rgba(255,255,255,.08)` | Hover state for the above |
| `--panel` | `#FFFFFF` | `#121A29` | **Elevated / floating** white block (modals, dropdowns, popovers, primary working panels) — pair with `--sh-sm`/`--sh-md` |
| `--panel-2` | `#F4F5F7` | `#1A2436` | Nested/secondary solid surface (e.g. table header) |
| `--panel-border` | `rgba(0,0,0,.10)` | `rgba(255,255,255,.12)` | Border for floating panels |
| `--primary-soft` / `--primary-border` | orange tint | orange tint | **Active / selected** surface highlight |
| `--border` | `rgba(20,33,61,.12)` | `rgba(255,255,255,.10)` | Default hairline border |
| `--input-bg` | `#FFFFFF` | `rgba(255,255,255,.05)` | Form fields (`.input`, `.field`, textareas) |
| `--text` | `#14213D` | `#E5E5E5` | Primary text |
| `--text-muted` | `…,.55` | `…,.55` | Secondary text |
| `--text-dim` | `…,.32` | `…,.28` | Tertiary / placeholders |

**Surface roles (light):** white **canvas** → faint-grey **default cards/tiles** (`--surface`)
→ white **elevated/floating blocks** lifted by `--sh-sm`/`--sh-md` (`--panel`) → **orange-tint
active/selected** (`--primary-soft` + `--primary-border`). Inputs are white (`--input-bg`).

`.cs-app` maps card tokens onto these: `--cs-card` → `--panel` (light) / `--surface`
(dark), `--cs-card-2` → `#EEF0F3` (light) / `--surface-hover` (dark). Wrapping a
studio page root in `.cs-app` gives it the polished `.btn` / `.card` / `.input`
system for free.

### Primary (orange) ramp
`--primary #FA7A05` · `--primary-strong #E86A00` · `--primary-ink` (text on soft
bg) · `--primary-soft` / `--primary-softer` (tinted fills) · `--primary-border`.

### Support accents (status chips / type badges)
`--teal` · `--coral` · `--green` · `--rose`, each with a `-soft` tint. Status pills:
**Hot** = rose, **Engaged** = teal, **Stalled** = amber, **none/new** = muted.

---

## Type · radii · shadows · motion

- **Fonts:** `Plus Jakarta Sans` (UI), `Inter` (fallback), `JetBrains Mono`
  (`.mono` — URLs, code, numeric).
- **Radii:** `--r-xl 24` · `--r-lg 18` · `--r-md 13` · `--r-sm 9` · `--r-pill 999`.
- **Shadows:** `--sh-sm` / `--sh-md` / `--sh-lg` (theme-aware) · `--sh-primary`
  (orange glow for primary buttons).
- **Motion:** `--ease` (`cubic-bezier(.22,.61,.36,1)`); entrances `cs-rise`,
  popovers `cs-pop` / `cs-pop-tl`, overlay `cs-fade`.

---

## Components

### Buttons (`.cs-app` classes in `globals.css`)
- `.btn` base; `.btn-primary` (orange fill + `--sh-primary`), `.btn-ghost`
  (bordered, `--cs-card`), `.btn-soft` (tinted `--primary-soft`); `.btn-sm` size.

### Surfaces
- `.card` (solid `--cs-card`, hairline border, `--sh-sm`), `.input` / `.field`
  (`--input-bg`, focus ring `--primary-softer`), pills (`--r-pill` + `-soft` tints).

### Radix primitives — `components/ui/` (token-styled, accessible)
- **`Modal`** (`@radix-ui/react-dialog`) — solid `--panel`, overlay + focus trap.
  Fixes the old translucent-modal bug; use for all dialogs.
- **`Select`** (`@radix-ui/react-select`) — token-styled trigger + floating panel.
  ⚠️ Item values must be non-empty strings (use a sentinel like `'default'`).
- **`SegmentedNav`** — rounded pill control with an active orange pill. Used by the
  studio sub-nav, the hub view switch, and in-page tab groups. `tone="dark"`
  variant = white-on-navy for the top `Banner`.
- **`Menu`** (`@radix-ui/react-dropdown-menu`) — row actions, account menu.

### Chrome
- Top **`Banner`** = navy `#14213D` bar with a `SegmentedNav tone="dark"` for
  primary tabs. **`SubNav`** = a `SegmentedNav` (light) with a muted section label.

---

## Do / Don't
- ✅ `var(--surface)` for **default** cards/tiles (faint grey on the white canvas);
  `var(--panel)` + a soft shadow for **elevated/floating** blocks (modals, dropdowns,
  primary panels); `var(--primary-soft)` + `--primary-border` for the **active/selected**
  item; `var(--input-bg)` for fields.
- ✅ Elevate with soft shadows (`--sh-sm`/`--sh-md`), not heavy borders.
- ✅ Reuse `components/ui/` primitives and `.cs-app` classes.
- ❌ Don't fill the page with `--panel` white or large flat borders — keep the white
  canvas and let grey tiles / shadows create hierarchy.
- ❌ Don't hardcode colours outside the sanctioned brand constants.
