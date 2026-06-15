import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { CollabTargetKind } from './studio/collab-service'

// Read + mark-read layer for the in-app notification inbox. Cross-user writes are
// done server-side by the notify-colleague edge function; the client only reads
// its own rows and flips read_at. Reads never throw — they degrade to empties.

/** Denormalized payload captured at creation (recipient can't read actor profiles). */
export interface NotificationPayload {
  actor_name?: string
  title?: string
  target_kind?: CollabTargetKind
  demo_id?: string
  brand_profile_id?: string
  stack_snapshot?: unknown
  message?: string
}

export interface AppNotification {
  id: string
  user_id: string
  organization_id: string
  type: string
  actor_id: string | null
  collab_share_id: string | null
  payload: NotificationPayload
  read_at: string | null
  created_at: string
}

export async function listNotifications(
  client: SupabaseClient | null,
  user: User | null,
  limit = 30,
): Promise<AppNotification[]> {
  if (!client || !user) return []
  const { data, error } = await client
    .from('notifications')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) return []
  return (data ?? []) as AppNotification[]
}

export async function unreadCount(
  client: SupabaseClient | null,
  user: User | null,
): Promise<number> {
  if (!client || !user) return 0
  const { count, error } = await client
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .is('read_at', null)
  if (error) return 0
  return count ?? 0
}

/** Mark specific notifications read (or all unread when ids omitted). */
export async function markRead(
  client: SupabaseClient | null,
  ids?: string[],
): Promise<number> {
  if (!client) return 0
  try {
    const { data, error } = await client.rpc('mark_notifications_read', {
      p_ids: ids ?? null,
    })
    if (error) return 0
    return (data as number) ?? 0
  } catch {
    return 0
  }
}

export async function markAllRead(client: SupabaseClient | null): Promise<number> {
  return markRead(client)
}
