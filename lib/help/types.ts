// Help Center content model.
//
// Articles are authored as markdown in docs/help/*.md and compiled by
// scripts/build-help.mjs into lib/help/content.generated.json (gitignored,
// regenerated on every predev/prebuild). These types describe that output;
// the parser is strict, so anything outside this model fails the build.

/** Audience a step is aimed at — rendered as a colored badge. */
export type HelpRole = 'creator' | 'presenter' | 'certifier' | 'org-admin'

/** Inline rich-text runs inside paragraphs, list items, notes and steps. */
export type Inline =
  | { k: 't'; text: string } // plain text
  | { k: 'b'; text: string } // **bold**
  | { k: 'i'; text: string } // *italic*
  | { k: 'c'; text: string } // `code`
  | { k: 'a'; text: string; href: string } // [text](href)

export interface HelpStep {
  title: string
  role?: HelpRole
  body: Inline[]
}

export type HelpBlock =
  | { type: 'h2'; text: string; id: string }
  | { type: 'p'; inlines: Inline[] }
  | { type: 'list'; items: Inline[][] }
  | { type: 'note'; tone: 'default' | 'warn'; inlines: Inline[] }
  | { type: 'steps'; steps: HelpStep[] }
  | {
      type: 'media'
      kind: 'image' | 'video' | 'embed'
      src: string
      caption: string
      /** For local /docs/... assets: whether the file existed at build time. */
      exists: boolean
      /** Optional poster frame for local /docs/ videos. */
      poster?: string
    }

export interface HelpArticle {
  slug: string
  title: string
  sectionKey: string
  order: number
  summary: string
  /** ISO date (YYYY-MM-DD) of the last meaningful edit — from frontmatter. */
  updated: string
  roles: HelpRole[]
  /** Source markdown filename inside docs/help/ (for "Edit on GitHub"). */
  file: string
  blocks: HelpBlock[]
  /** Pre-flattened plain text of title + summary + body, for search. */
  searchText: string
}

export interface HelpContent {
  sections: string[]
  articles: HelpArticle[]
}
