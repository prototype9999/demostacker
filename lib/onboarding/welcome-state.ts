import type { SupabaseClient, User } from '@supabase/supabase-js'

export interface WelcomeState {
  welcomeSeen: boolean
  samplesProvisioned: boolean
  gettingStartedId?: string
  explainerId?: string
  templateId?: string
  hubId?: string
  gettingStartedToken?: string
}

const EMPTY: WelcomeState = { welcomeSeen: false, samplesProvisioned: false }

function cacheKey(user: User | null): string {
  return user ? `demostacker_welcome:${user.id}` : 'demostacker_welcome'
}

function readLocal(user: User | null): WelcomeState {
  try {
    const raw = localStorage.getItem(cacheKey(user))
    if (raw) return { ...EMPTY, ...(JSON.parse(raw) as WelcomeState) }
  } catch {}
  return { ...EMPTY }
}

function writeLocal(user: User | null, state: WelcomeState): void {
  try {
    localStorage.setItem(cacheKey(user), JSON.stringify(state))
  } catch {}
}

function fromConfig(raw: unknown): WelcomeState | null {
  if (!raw || typeof raw !== 'object') return null
  const welcome = (raw as { welcome?: unknown }).welcome
  if (!welcome || typeof welcome !== 'object') return null
  return { ...EMPTY, ...(welcome as WelcomeState) }
}

/** Load welcome flags. Prefers the signed-in user's config row, then local cache. */
export async function loadWelcomeState(
  client: SupabaseClient | null,
  user: User | null,
): Promise<WelcomeState> {
  const local = readLocal(user)
  if (!client || !user) return local
  try {
    const { data } = await client.from('user_configs').select('config').eq('user_id', user.id).maybeSingle()
    const remote = fromConfig(data?.config)
    if (remote) {
      const merged = { ...local, ...remote }
      writeLocal(user, merged)
      return merged
    }
  } catch {}
  return local
}

/** Persist welcome flags locally and, when signed in, on the user's config row. */
export async function saveWelcomeState(
  client: SupabaseClient | null,
  user: User | null,
  patch: Partial<WelcomeState>,
): Promise<WelcomeState> {
  const next = { ...(await loadWelcomeState(client, user)), ...patch }
  writeLocal(user, next)
  if (!client || !user) return next
  try {
    const { data } = await client.from('user_configs').select('config').eq('user_id', user.id).maybeSingle()
    const prev = data?.config && typeof data.config === 'object' ? (data.config as Record<string, unknown>) : {}
    await client.from('user_configs').upsert(
      { user_id: user.id, config: { ...prev, welcome: next } },
      { onConflict: 'user_id' },
    )
  } catch {}
  return next
}
