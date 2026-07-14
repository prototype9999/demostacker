// Client-side search over the compiled help content.
//
// Plain case-insensitive substring matching — at this corpus size (~16
// articles) it beats a fuzzy index for predictability, and substring works
// unchanged for ja/ko where lowercasing is a no-op.

import { ARTICLES } from './content'
import type { HelpArticle } from './types'

export interface HelpSearchResult {
  article: HelpArticle
  /** Snippet around the first body match, split for <mark>-style highlighting. */
  snippet: { pre: string; match: string; post: string }
}

const SNIPPET_BEFORE = 40
const SNIPPET_AFTER = 100

function snippetAround(text: string, index: number, length: number) {
  const start = Math.max(0, index - SNIPPET_BEFORE)
  const end = Math.min(text.length, index + length + SNIPPET_AFTER)
  return {
    pre: (start > 0 ? '…' : '') + text.slice(start, index),
    match: text.slice(index, index + length),
    post: text.slice(index + length, end) + (end < text.length ? '…' : ''),
  }
}

export function searchArticles(query: string): HelpSearchResult[] {
  const q = query.trim().toLowerCase()
  if (!q) return []

  const scored: { score: number; result: HelpSearchResult }[] = []
  for (const article of ARTICLES) {
    const titleHit = article.title.toLowerCase().indexOf(q)
    const summaryHit = article.summary.toLowerCase().indexOf(q)
    const bodyHit = article.searchText.toLowerCase().indexOf(q)
    if (titleHit === -1 && summaryHit === -1 && bodyHit === -1) continue

    // searchText starts with title + summary, so prefer a match beyond them
    // for the snippet when one exists.
    const headLength = article.title.length + 1 + article.summary.length
    const bodyOnlyHit = article.searchText.toLowerCase().indexOf(q, headLength)
    const snippetAt = bodyOnlyHit !== -1 ? bodyOnlyHit : Math.max(bodyHit, 0)

    scored.push({
      score: titleHit !== -1 ? 3 : summaryHit !== -1 ? 2 : 1,
      result: { article, snippet: snippetAround(article.searchText, snippetAt, q.length) },
    })
  }

  // Stable: ties keep reading order (ARTICLES is pre-sorted).
  return scored.sort((a, b) => b.score - a.score).map((s) => s.result)
}
