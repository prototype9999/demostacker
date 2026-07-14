// Typed access to the compiled Help Center content.
//
// content.generated.json is produced by scripts/build-help.mjs (predev/
// prebuild) from docs/help/*.md — run `npm run build:help` if your editor
// complains it is missing.

import { RELEASES } from '@/lib/changelog'
import generated from './content.generated.json'
import type { HelpArticle, HelpContent } from './types'

const content = generated as HelpContent

/** Section keys in sidebar order (docs/help/sections.json). */
export const SECTIONS: string[] = content.sections

/** All articles, pre-sorted by (section order, article order, slug). */
export const ARTICLES: HelpArticle[] = content.articles

/** Docs are versioned with the app: the newest release stamps every page. */
export const HELP_VERSION = RELEASES[0].version

/** Base URL for "Edit on GitHub" links; append an article's `file`. */
export const GITHUB_DOC_BASE = 'https://github.com/prototype9999/demostacker/blob/main/docs/help/'

/** Repo root link for the sidebar footer. */
export const GITHUB_REPO_URL = 'https://github.com/prototype9999/demostacker'

export function getArticle(slug: string): HelpArticle | undefined {
  return ARTICLES.find((a) => a.slug === slug)
}

/** Neighbours in reading order, for the Previous/Next pagination cards. */
export function prevNext(slug: string): { prev?: HelpArticle; next?: HelpArticle } {
  const i = ARTICLES.findIndex((a) => a.slug === slug)
  if (i === -1) return {}
  return { prev: ARTICLES[i - 1], next: ARTICLES[i + 1] }
}

/** Maps a section key ("getting-started") to its i18n key ("gettingStarted"). */
export function sectionLabelKey(sectionKey: string): string {
  return 'help.sections.' + sectionKey.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
}
