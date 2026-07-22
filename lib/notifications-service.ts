import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { CollabTargetKind } from './studio/collab-service'

// Read + mark-read layer for the in-app notification inbox. Cross-user writes are
// done server-side by the notify-colleague edge function; the client only reads
// its own rows and flips read_at. Reads never throw — they degrade to empties.

/** Denormalized payload captured at creation (recipient can't read actor profiles). */
export interface NotificationPayload {
  actor_name?: string
  title?: string
  target_kind?: CollabTargetKind | string
  demo_id?: string
  brand_profile_id?: string
  stack_snapshot?: unknown
  message?: string
  /** share_first_open (notify-first-open edge function) fields. */
  share_id?: string
  /** Viewer name/email when known; absent = anonymous viewer. */
  viewer_label?: string | null
  /** recipient_id or the anonymous session id — the alert dedupe key. */
  viewer_key?: string
  /** hub_question (notify-hub-question edge fn): reply address when the share
   *  gate captured one; absent = anonymous question. */
  viewer_email?: string | null
  /** org_cert_submitted / org_cert_reviewed (notify-org-library edge fn). */
  item_id?: string
  /** Review outcome on org_cert_reviewed: 'certified' | 'rejected'. */
  status?: string
}

export interface AppNotification {
  id: string
  user_id: string
  /** Null for owner-personal alerts (e.g. share_first_open) without an org. */
  organization_id: string | null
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
