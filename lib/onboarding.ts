import type { SupabaseClient } from '@supabase/supabase-js'

// Client wrappers for Cloud self-serve onboarding (join requests and
// workspace creation). Server side: supabase/migrations/20261211000002_*.

export interface MyJoinRequest {
  status: 'pending' | 'approved' | 'declined'
  organization_name: string
  created_at: string
}

export interface PendingJoinRequest {
  id: string
  email: string | null
  full_name: string | null
  created_at: string
}

/** The caller's own join request, or null when they never asked to join. */
export async function getMyJoinRequest(client: SupabaseClient): Promise<MyJoinRequest | null> {
  const { data, error } = await client.rpc('my_join_request')
  if (error) return null
  return (data as MyJoinRequest | null) ?? null
}

/** Pending, email-confirmed requests to join the caller's workspace (admins). */
export async function listJoinRequests(client: SupabaseClient): Promise<PendingJoinRequest[]> {
  const { data, error } = await client.rpc('list_join_requests')
  if (error) return []
  return (data as PendingJoinRequest[]) ?? []
}

/** Approve or decline a request. Throws with the RPC's error code
 *  (ORG_SEATS_FULL, REQUEST_NOT_PENDING, NOT_ALLOWED) in the message. */
export async function decideJoinRequest(client: SupabaseClient, id: string, approve: boolean): Promise<void> {
  const { error } = await client.rpc('decide_join_request', { p_request: id, p_approve: approve })
  if (error) throw new Error(error.message)
}

/** Start a free-trial workspace for a signed-in person who has none. */
export async function createMyWorkspace(client: SupabaseClient, company: string): Promise<void> {
  const { error } = await client.rpc('create_my_workspace', { p_company: company })
  if (error) throw new Error(error.message)
}
