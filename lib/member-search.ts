// Shared colleague-matching for the share modal and the Teams add-member box.
// Filters an in-memory org roster (from list_org_members) so search works by first
// name, last name, partials, in any order, accent-insensitively, with an optional
// "@" tag prefix for quick mention-style tagging.

export interface MemberLike {
  full_name?: string | null
  email: string
}

/** Lowercase + strip diacritics so "gomez" matches "Gómez". */
export function normalizeText(s: string): string {
  // ̀-ͯ = combining diacritical marks, removed after NFD decomposition.
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/**
 * True if every whitespace-separated token in `query` appears (as a normalized
 * substring) in the member's full name, any name part, or email. A leading "@"
 * is treated as a tagging trigger and stripped. An empty query matches everyone.
 */
export function matchMember(member: MemberLike, query: string): boolean {
  const cleaned = query.trim().replace(/^@+/, '').trim()
  if (!cleaned) return true
  const haystack = normalizeText(`${member.full_name ?? ''} ${member.email}`)
  const tokens = normalizeText(cleaned).split(/\s+/).filter(Boolean)
  return tokens.every((tok) => haystack.includes(tok))
}

/** Filter a roster by `query`, optionally capping the number of results. */
export function filterMembers<T extends MemberLike>(list: T[], query: string, limit?: number): T[] {
  const matched = list.filter((m) => matchMember(m, query))
  return typeof limit === 'number' ? matched.slice(0, limit) : matched
}
