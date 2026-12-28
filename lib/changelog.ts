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
    version: '26.12-3',
    date: '2026-12-28',
    headline: 'Clearer privacy for viewers',
    items: [
      {
        title: 'Viewers choose whether to allow session replay',
        description:
          'Shared links now ask before recording cursor, scroll and click replays, and viewers can stop at any time. Opens, watch time and item views work as before.',
      },
      {
        title: 'Self-hosted fonts',
        description: 'All fonts, including hub brand fonts, now load from DemoStacker itself instead of Google.',
      },
    ],
  },
  {
    version: '26.12-2',
    date: '2026-12-28',
    headline: 'Welcome guide and starter samples',
    items: [
      {
        title: 'Welcome page for new workspaces',
        description:
          'New accounts open a welcome guide that can be skipped and stays available from Studio home. Viewers are not given authoring samples.',
      },
      {
        title: 'Starter demos and a sample hub',
        description:
          'A getting-started tour, an explainer video, a copyable Lumen Analytics template and a draft sample hub are added once. They are not shared externally.',
      },
    ],
  },
  {
    version: '26.12-1',
    date: '2026-12-10',
    headline: 'Start free on DemoStacker Cloud',
    items: [
      {
        title: 'Free 14-day trial, no card',
        description:
          'Sign up without a company code and get every Cloud feature, including AI Assist, for 14 days. The top bar shows how many trial days are left.',
      },
      {
        title: 'Free plan',
        description:
          'After the trial your workspace stays free: keep building and presenting, with one hub shared externally and "Powered by DemoStacker" in its public footer. Upgrade anytime to share more.',
      },
    ],
  },
  {
    version: '26.11-1',
    date: '2026-11-05',
    headline: 'Studio Home',
    items: [
      {
        title: 'Studio Home',
        description:
          'Studio opens on a dashboard: shares that need a follow-up, your live hub, recent demos, and hub views for the last 7 days. Record and New demo stay one click away.',
      },
    ],
  },
  {
    version: '26.08-1',
    date: '2026-08-30',
    headline: 'Booth Mode hubs',
    items: [
      {
        title: 'Booth Mode — a new hub layout',
        description:
          'The create dialog gains a third card: a Booth Mode hub is your event kiosk — an attract landing with up to five buttons, each opening one of your Stacks in the classic booth player, the ROI Calculator, or a web link, with a navigation that stays visible on every page.',
      },
      {
        title: 'Landing designer',
        description:
          'Edit everything in place on the canvas — the headline, the tagline and the buttons themselves: rename a button inline, point it at a Stack, the ROI Calculator or a web link from its toolbar, and add, remove or reorder buttons right on the page. Flip one hub Live on the Booth View (one at a time); a new per-user toggle shows or hides the Booth View tab in your main menu — and the ROI Calculator tab moved off the top bar into booth landings.',
      },
      {
        title: 'Public booth links',
        description:
          'Sharing a booth hub needs no special mode: its public link opens on the landing with the Stacks frozen inside, works for organisers and visitors without an account, and lets anonymous visitors run the ROI Calculator and email themselves the report (you are CC’d; the lead lands in analytics). Sharing with colleagues carries the Stacks too — and duplicating a shared booth copies them into your own hubs.',
      },
      {
        title: 'Booth USB bundles',
        description:
          'The offline USB bundle now packages the whole booth: landing, buttons and every referenced Stack in offline.html, with the ROI Calculator available in the server-based launch — fully offline except web links and the email report.',
      },
    ],
  },
  {
    version: '26.07-2',
    date: '2026-07-20',
    headline: 'Elements, themes & player customisation',
    items: [
      {
        title: 'Hotspot & tooltip call-outs',
        description:
          'Hotspots are now a pulsing dot with a floating call-out card: snap it to 12 positions or drag it anywhere — the pointer keeps aiming at the target — rotate it with one click (Shift+R), and add a spotlight, backdrop dim, step counter, back arrow, or hide-until-hover.',
      },
      {
        title: 'Arrow element',
        description:
          'Point at anything: drag from tail to head, pick a straight or curved shaft and a solid, pulsing, hollow, or draw-itself-in style — with the same optional card and button as tooltips.',
      },
      {
        title: 'Modals that edit in place',
        description:
          'Type titles and text directly inside text and media modals on the canvas. Media uploads land in your Library for reuse, and every button opens Button options — label, styling, and what it does: continue, next step, jump to a chapter, or open a URL.',
      },
      {
        title: 'Clips wait for the viewer',
        description:
          'Elements placed on a Video Mix clip pause the footage while they are on screen — new clip elements have Pause video on by default, and clicking the element or its button resumes exactly where it stopped.',
      },
      {
        title: 'Workspace themes',
        description:
          'Create named color themes — accent, beacon, card and button colors — shared across your organization. Apply one per demo, and the workspace default styles every new demo automatically.',
      },
      {
        title: 'Browser frame & share page background',
        description:
          'Wrap the played demo in a browser window with traffic-light dots, and pick the background color shown around it on its public share page.',
      },
      {
        title: 'Player views',
        description:
          'Choose how viewers navigate: the classic Prev/Next buttons with step dots, or a slim progress bar along the bottom that fills as clips play, previews steps on hover, and jumps on click.',
      },
      {
        title: 'Live style preview',
        description:
          'Demo settings now shows a miniature of the player beside the style options, updating instantly as you pick colors, frames, and navigation.',
      },
    ],
  },
  {
    version: '26.07-1',
    date: '2026-07-01',
    headline: 'Sandbox Mode, Library & Video Mix',
    items: [
      {
        title: 'Sandbox Mode (beta)',
        description:
          'Capture any web page as a live, editable clone. Personalise the on-screen text and numbers — no engineering needed — then wire clicks so viewers can explore it like the real app.',
      },
      {
        title: 'Unified Library',
        description:
          'My Demos is now a single Library for every demo and the video clips, images, and slides you capture or upload — reusable across the studio.',
      },
      {
        title: 'Video Mix editor polish',
        description:
          'Real clip playback, a draggable timing pill, keyboard playback shortcuts, a centered toolbar, and Intro/Outro pages that match the finished demo.',
      },
      {
        title: 'Capture extension side panel',
        description:
          'The browser capture extension is now a docked side panel with a reliable one-click sign-in, so capturing screens stays in view while you work.',
      },
      {
        title: 'Sturdier public share links',
        description:
          'Fixed an issue where some public demo links could fail to load for signed-out viewers.',
      },
    ],
  },
  {
    version: '26.06-8',
    date: '2026-06-26',
    headline: 'New demo types & browser capture',
    items: [
      {
        title: 'Choose your demo type',
        description:
          'The New Demo screen now lets you start a Standard step-by-step walkthrough or a Video Mix, each with an editor tailored to that format.',
      },
      {
        title: 'Video Mix',
        description:
          'Combine screen-recording clips and still frames on a timeline with callouts to tell a guided, narrated story.',
      },
      {
        title: 'Browser capture extension',
        description:
          'A new DemoStacker browser extension captures any web app screen straight into your Library, secured with a short-lived sign-in token.',
      },
      {
        title: 'Privacy policy page',
        description:
          'Added a public privacy policy covering exactly what the capture extension does and does not access.',
      },
    ],
  },
  {
    version: '26.06-7',
    date: '2026-06-15',
    headline: 'Teams, roles & richer profiles',
    items: [
      {
        title: 'Teams',
        description:
          'Group colleagues into org-shared Teams so you can share a demo with a whole team at once, and let creators act as team leads.',
      },
      {
        title: 'Roles: Viewer, Creator, Admin',
        description:
          'A three-tier role system with a new Org Admin page to manage seats, and reversible disable/enable in place of permanent deletion.',
      },
      {
        title: 'Share with everyone at your company',
        description:
          'A one-click option to share a demo org-wide, in addition to specific colleagues and teams.',
      },
      {
        title: 'Fuller user profiles',
        description:
          'Edit your avatar, job title, and password from your profile; your role is shown and locked.',
      },
      {
        title: 'Multi-video booth loop',
        description:
          'A stack’s booth/idle screen can now cycle through several loop videos instead of just one.',
      },
    ],
  },
  {
    version: '26.06-6',
    date: '2026-06-14',
    headline: 'Sharing, collaboration & analytics',
    items: [
      {
        title: 'One Share button',
        description:
          'Internal and external sharing are combined into a single Share modal, so there is one place to grant access and copy a link.',
      },
      {
        title: 'Share with colleagues',
        description:
          'Share demos with people at your company and notify them, with global search to find content shared with you.',
      },
      {
        title: 'Sharing analytics',
        description:
          'See how your shared demos are performing, with follow-up actions surfaced alongside the numbers.',
      },
      {
        title: 'Brand profiles',
        description:
          'Reusable brand profiles for your demos — private by default, with opt-in sharing across your organization.',
      },
      {
        title: 'Tenant isolation hardening',
        description:
          'Tightened access rules so shared content stays scoped to the right people and organization.',
      },
    ],
  },
  {
    version: '26.06-5',
    date: '2026-06-12',
    headline: 'Organizations & accounts',
    items: [
      {
        title: 'Organizations & company-code signup',
        description:
          'Join your company with a code at signup; owners get an admin view and features can be gated per organization.',
      },
      {
        title: 'Name & company on your account',
        description:
          'Signup and your profile now capture your name and company, with the fields pre-filled where we can.',
      },
      {
        title: 'Smoother signup',
        description:
          'You are signed in automatically after signup, with a clear reminder to verify your email.',
      },
      {
        title: 'Usage analytics',
        description:
          'Added privacy-friendly product analytics to help us improve the app.',
      },
    ],
  },
  {
    version: '26.06-4',
    date: '2026-06-10',
    headline: 'Stacks & Booth Mode',
    items: [
      {
        title: 'Events are now “Stacks”',
        description:
          'Renamed Events to Stacks across the app, with the stacks list moved into a left sidebar rail.',
      },
      {
        title: 'Booth Mode',
        description:
          'Publish a stack live and open its hosted hub in one step — ideal for a trade-show booth or a shared link.',
      },
      {
        title: 'Per-stack online/offline & auto-save',
        description:
          'Toggle each stack between online and offline, with your edits saved automatically as you go.',
      },
      {
        title: 'Drag-to-reorder & duplicate',
        description:
          'Reorder topic cards by dragging, duplicate an entire stack, and see real content previews in item thumbnails.',
      },
    ],
  },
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
