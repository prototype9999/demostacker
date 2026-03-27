import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { AppConfig, DemoEvent } from './types'

function generateId() {
  return Math.random().toString(36).slice(2, 10)
}

function makeEmpty(): AppConfig {
  const id = generateId()
  const defaultEvent: DemoEvent = { id, name: 'Default', loop_video_url: '', topics: [] }
  return { events: [defaultEvent], activeEventId: id }
}

export function migrateConfig(raw: unknown): AppConfig {
  if (!raw || typeof raw !== 'object') return makeEmpty()
  const obj = raw as Record<string, unknown>

  // Already new format
  if (Array.isArray(obj.events) && obj.events.length > 0) {
    return raw as AppConfig
  }

  // Legacy format: { loop_video_url, topics }
  if (Array.isArray(obj.topics)) {
    const id = generateId()
    const defaultEvent: DemoEvent = {
      id,
      name: 'Default',
      loop_video_url: (obj.loop_video_url as string) || '',
      topics: obj.topics as DemoEvent['topics'],
    }
    return { events: [defaultEvent], activeEventId: id }
  }

  return makeEmpty()
}

export async function loadConfig(
  supabaseClient: SupabaseClient | null,
  user: User | null,
): Promise<AppConfig> {
  // Try Supabase first if logged in
  if (supabaseClient && user) {
    try {
      const { data } = await supabaseClient
        .from('user_configs')
        .select('config')
        .eq('user_id', user.id)
        .single()
      if (data?.config) return migrateConfig(data.config)
    } catch {}
  }

  // Try localStorage
  try {
    const stored = localStorage.getItem('demostacker_config')
    if (stored) return migrateConfig(JSON.parse(stored))
  } catch {}

  // Try /config.json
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
  localStorage.setItem('demostacker_config', JSON.stringify(config))

  if (supabaseClient && user) {
    try {
      await supabaseClient.from('user_configs').upsert(
        { user_id: user.id, config: config as unknown as Record<string, unknown> },
        { onConflict: 'user_id' },
      )
    } catch {}
  }
}
