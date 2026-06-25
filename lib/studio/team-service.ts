import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { ProfileRole } from '@/lib/org-types'

// CRUD for org-shared Teams (groupings of colleagues). Reads/writes are governed
// by the RLS in 20260614000002_teams.sql; a user with no organization simply gets
// empty reads and rejected writes. Follows the demo-service.ts / collab-service.ts
// null-guard style: reads degrade to safe empties, user-triggered writes throw.

export interface Team {
  id: string
  organization_id: string
  name: string
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface TeamWithMembers extends Team {
  memberIds: string[]
}

export interface OrgMemberFull {
  id: string
  full_name: string | null
  email: string
  role: ProfileRole
  disabled?: boolean
  /** Profile creation date (ISO). Surfaced as "Joined" on the Org Admin page. */
  created_at?: string
}

// ─── Reads ───────────────────────────────────────────────────────────────────

/** Teams in the caller's org (RLS-scoped). Newest activity first. */
export async function listTeams(client: SupabaseClient | null): Promise<Team[]> {
  if (!client) return []
  const { data, error } = await client
    .from('teams')
    .select('*')
    .order('created_at', { ascending: true })
  if (error) return []
  return (data ?? []) as Team[]
}

/** A team with its member user-ids (via the join), or null. */
export async function getTeam(
  client: SupabaseClient | null,
  teamId: string,
): Promise<TeamWithMembers | null> {
  if (!client) return null
  const { data, error } = await client
    .from('teams')
    .select('*, team_members(user_id)')
    .eq('id', teamId)
    .single()
  if (error || !data) return null
  const { team_members, ...team } = data as Record<string, unknown>
  const memberIds = ((team_members as { user_id: string }[] | undefined) ?? []).map((m) => m.user_id)
  return { ...(team as unknown as Team), memberIds }
}

/** Member user-ids of a team. */
export async function listTeamMembers(
  client: SupabaseClient | null,
  teamId: string,
): Promise<string[]> {
  if (!client) return []
  const { data, error } = await client
    .from('team_members')
    .select('user_id')
    .eq('team_id', teamId)
  if (error) return []
  return (data ?? []).map((r) => (r as { user_id: string }).user_id)
}

/** The caller's full org roster (incl. self) via the list_org_members RPC. */
export async function listOrgMembers(client: SupabaseClient | null): Promise<OrgMemberFull[]> {
  if (!client) return []
  try {
    const { data, error } = await client.rpc('list_org_members')
    if (error) return []
    return (data ?? []) as OrgMemberFull[]
  } catch {
    return []
  }
}

// ─── Writes ──────────────────────────────────────────────────────────────────

export async function createTeam(
  client: SupabaseClient,
  user: User,
  organizationId: string,
  name: string,
): Promise<Team> {
  const { data, error } = await client
    .from('teams')
    .insert({ organization_id: organizationId, created_by: user.id, name: name || 'Untitled team' })
    .select('*')
    .single()
  if (error) throw error
  return data as Team
}

export async function renameTeam(
  client: SupabaseClient,
  teamId: string,
  name: string,
): Promise<void> {
  const { error } = await client
    .from('teams')
    .update({ name, updated_at: new Date().toISOString() })
    .eq('id', teamId)
  if (error) throw error
}

export async function deleteTeam(client: SupabaseClient, teamId: string): Promise<void> {
  const { error } = await client.from('teams').delete().eq('id', teamId)
  if (error) throw error
}

export async function addTeamMember(
  client: SupabaseClient,
  teamId: string,
  userId: string,
): Promise<void> {
  const { error } = await client
    .from('team_members')
    .upsert({ team_id: teamId, user_id: userId }, { onConflict: 'team_id,user_id', ignoreDuplicates: true })
  if (error) throw error
}

export async function removeTeamMember(
  client: SupabaseClient,
  teamId: string,
  userId: string,
): Promise<void> {
  const { error } = await client
    .from('team_members')
    .delete()
    .eq('team_id', teamId)
    .eq('user_id', userId)
  if (error) throw error
}
