import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { AppConfig, DemoEvent } from './types'
import { withUserConfigLock } from './user-config-write'

function generateId() {
  return Math.random().toString(36).slice(2, 10)
}

function makeEmpty(): AppConfig {
  const id = generateId()
  const defaultEvent: DemoEvent = { id, name: 'Default', topics: [] }
  return { events: [defaultEvent], activeEventId: id }
}

export function migrateConfig(raw: unknown): AppConfig {
  if (!raw || typeof raw !== 'object') return makeEmpty()
  const obj = raw as Record<string, unknown>

  // Already new format
  if (Array.isArray(obj.events) && obj.events.length > 0) {
    return boothFields(raw as AppConfig)
  }

  // Legacy format: { topics }
  if (Array.isArray(obj.topics)) {
    const id = generateId()
    const defaultEvent: DemoEvent = {
      id,
      name: 'Default',
      topics: obj.topics as DemoEvent['topics'],
    }
    return { events: [defaultEvent], activeEventId: id }
  }

  return makeEmpty()
}

/** Booth fields only. Sibling keys such as welcome flags stay on the stored row. */
function boothFields(config: AppConfig): AppConfig {
  return {
    events: config.events,
    activeEventId: config.activeEventId,
    ...(config.booth ? { booth: config.booth } : {}),
  }
}

function isBoothConfig(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false
  const obj = raw as { events?: unknown; topics?: unknown }
  return Array.isArray(obj.events) || Array.isArray(obj.topics)
}

// The shared local cache + shipped starter are for the ANONYMOUS booth / offline
// (USB bundle) case only. Authenticated users get a per-user cache key so one
// account can never read another's config out of a shared browser.
const GLOBAL_CACHE_KEY = 'demostacker_config'

function cacheKey(user: User | null): string {
  return user ? `${GLOBAL_CACHE_KEY}:${user.id}` : GLOBAL_CACHE_KEY
}

export async function loadConfig(
  supabaseClient: SupabaseClient | null,
  user: User | null,
): Promise<AppConfig> {
  // Authenticated: a user's config is ONLY their own Supabase row, cached
  // locally under a per-user key. We deliberately do NOT fall back to the shared
  // global cache or /config.json here — that let a freshly-created account
  // inherit whatever the previous account left in this browser, which the
  // content editor's auto-save then persisted into the new account's own row.
  if (supabaseClient && user) {
    try {
      const { data } = await supabaseClient
        .from('user_configs')
        .select('config')
        .eq('user_id', user.id)
        .maybeSingle()
      const raw = data?.config
      // Accept current `{ events }` rows and legacy `{ topics }` rows. A
      // welcome-only object is not a booth config, so it must not hide the cache.
      if (isBoothConfig(raw)) {
        return migrateConfig(raw)
      }
    } catch {}

    try {
      const stored = localStorage.getItem(cacheKey(user))
      if (stored) return migrateConfig(JSON.parse(stored))
    } catch {}

    // New account with no config yet — start empty, never borrow another's.
    return makeEmpty()
  }

  // Anonymous (booth / offline USB bundle): shared local cache, then the shipped
  // starter config, then empty.
  try {
    const stored = localStorage.getItem(GLOBAL_CACHE_KEY)
    if (stored) return migrateConfig(JSON.parse(stored))
  } catch {}

  try {
    const res = await fetch('/config.json')
    if (res.ok) return migrateConfig(await res.json())
  } catch {}

  return makeEmpty()
}

export async function saveConfig(
  supabaseClient: SupabaseClient | null,
  user: User | null,
  config: AppConfig,
): Promise<void> {
  // Cache under the caller's own key (per-user when signed in) so a later
  // account on this browser can't pick it up as its own.
  try {
    localStorage.setItem(cacheKey(user), JSON.stringify(config))
  } catch {}

  if (supabaseClient && user) {
    try {
      await withUserConfigLock(async () => {
        // Keep sibling keys such as welcome flags when the booth/config editor saves.
        const { data, error } = await supabaseClient.from('user_configs').select('config').eq('user_id', user.id).maybeSingle()
        if (error) return
        const prev = data?.config && typeof data.config === 'object' ? (data.config as Record<string, unknown>) : {}
        // Write booth fields only. Spreading a previously loaded config would
        // restore welcome flags captured at load time and undo a later skip.
        const next: Record<string, unknown> = { ...prev, ...boothFields(config) }
        if (prev.welcome !== undefined) next.welcome = prev.welcome
        else delete next.welcome
        await supabaseClient.from('user_configs').upsert(
          { user_id: user.id, config: next },
          { onConflict: 'user_id' },
        )
      })
    } catch {}
  }
}
