import type { SupabaseClient, User } from '@supabase/supabase-js'
import { loadConfig } from '@/lib/config-service'
import { listDemos } from './demo-service'
import { listBrandProfiles } from './brand-service'
import { listSharedWithMe } from './collab-service'

// Builds a flat, client-side index for the global content search palette. Sources
// are loaded once when the palette opens and filtered in the browser by title.
// Every source is guarded independently so one failure never blanks the others.

export type SearchKind = 'demo' | 'stack' | 'brand' | 'shared'

export interface SearchResult {
  kind: SearchKind
  id: string
  title: string
  href: string
}

export async function aggregateSearchIndex(
  client: SupabaseClient | null,
  user: User | null,
): Promise<SearchResult[]> {
  if (!client || !user) return []

  const [demos, config, brands, shared] = await Promise.all([
    listDemos(client, user).catch(() => []),
    loadConfig(client, user).catch(() => ({ events: [], activeEventId: '' })),
    listBrandProfiles(client, user).catch(() => []),
    listSharedWithMe(client, user).catch(() => []),
  ])

  const results: SearchResult[] = []

  for (const d of demos) {
    results.push({ kind: 'demo', id: d.id, title: d.title, href: `/studio/edit?id=${d.id}` })
  }
  for (const e of config.events) {
    results.push({ kind: 'stack', id: e.id, title: e.name, href: `/studio/content?event=${e.id}` })
  }
  // Only the user's own brand profiles are deep-linkable in the brand editor.
  for (const b of brands.filter((b) => b.created_by === user.id)) {
    results.push({ kind: 'brand', id: b.id, title: b.name, href: `/studio/brand?brand=${b.id}` })
  }
  for (const s of shared) {
    results.push({ kind: 'shared', id: s.id, title: s.title, href: '/studio/demos?view=shared' })
  }

  return results
}

/** Case-insensitive substring match on the title. */
export function filterResults(index: SearchResult[], query: string): SearchResult[] {
  const q = query.trim().toLowerCase()
  if (!q) return index
  return index.filter((r) => r.title.toLowerCase().includes(q))
}
