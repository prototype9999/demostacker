// Changelog — the single source of truth for the /whats-new page.
//
// Versioning scheme: `YY.MM-N` — two-digit year, two-digit month, and the Nth
// release shipped that month. e.g. "26.06-3" = the 3rd release in June 2026.
//
// To ship a release: PREPEND a new entry to RELEASES (newest first). Keep the
// bullets short and user-facing; this content is intentionally English-only.

export interface ReleaseItem {
  /** Short feature name. */
  title: string
  /** One-line description of what it does for the user. */
  description: string
}

export interface Release {
  /** `YY.MM-N` version string. */
  version: string
  /** ISO date (YYYY-MM-DD) the release shipped. */
  date: string
  /** Optional one-line theme for the release. */
  headline?: string
  items: ReleaseItem[]
}

// Newest first.
export const RELEASES: Release[] = [
  {
    version: '26.06-3',
    date: '2026-06-09',
    headline: 'Cleaner navigation & account',
    items: [
      {
        title: 'Two-bar navigation',
        description:
          'Consolidated three stacked toolbars into two: the main sections live in the top bar, and a single second bar shows the options for whatever section you are in.',
      },
      {
        title: 'Profile moved to the top bar',
        description:
          'Your profile avatar is now always available at the top-right, on every page.',
      },
      {
        title: 'Account is a top-level page',
        description:
          'Account & preferences moved to its own /account page instead of living under the Studio section.',
      },
      {
        title: 'Easier hub menu handle',
        description:
          'The hub menu show/hide control is now a large, vertically-centered handle that is easy to find and click.',
      },
      {
        title: 'Removed the Grid view',
        description: 'Retired the unused hub Grid (tiles) view to simplify the experience.',
      },
    ],
  },
  {
    version: '26.06-2',
    date: '2026-06-07',
    headline: 'Demo editor & recording upgrades',
    items: [
      {
        title: 'Reorganized demo editor',
        description:
          'Demo settings now sit at the top, every step is a collapsible accordion, and Publish/Save are pinned at the bottom of the inspector.',
      },
      {
        title: 'Recording countdown',
        description:
          'A 3-2-1 countdown plays after you pick a screen and before recording starts, so the first moment is no longer wasted.',
      },
      {
        title: 'Widescreen guidance + live preview',
        description:
          'Recording nudges you toward a 16:9 area and shows a live preview of exactly what is being captured, framed by a recording border.',
      },
    ],
  },
  {
    version: '26.06-1',
    date: '2026-06-05',
    headline: 'Studio & Content Stack redesign',
    items: [
      {
        title: 'Redesigned Content Stack & Account',
        description:
          'A friendlier, DemoStacker-orange redesign of the Content Stack manager, plus a brand-new Account page.',
      },
      {
        title: 'Light mode by default',
        description:
          'The app now defaults to the light theme, with a theme toggle in Account preferences.',
      },
      {
        title: 'Edit call-out cards on the canvas',
        description:
          'Welcome, exit, and beacon call-out cards are edited directly on the step, with a pixel-true preview of what viewers see.',
      },
      {
        title: 'Drag & resize callout cards',
        description:
          'Beacon callout cards can be dragged to reposition and resized right on the demo canvas.',
      },
    ],
  },
]

/** The current (latest) version string. */
export const CURRENT_VERSION = RELEASES[0].version
