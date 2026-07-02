import type { SupabaseClient } from '@supabase/supabase-js'
import type { ProfileRole } from '@/lib/org-types'
import { listOrgMembers, type OrgMemberFull } from '@/lib/studio/team-service'

// Data layer for the Org Admin page (admin-tier org/user management). Mirrors the
// null-guard read / throwing-write style of team-service.ts and org-service.ts.
// All privileged mutations go through SECURITY DEFINER RPCs (20260615000001) or the
// invite-user edge function, which re-authorize org-admin-within-own-org server-side.

export type { OrgMemberFull }

/** The caller's org roster (id/full_name/email/role), via the list_org_members RPC. */
export async function listOrgUsers(client: SupabaseClient | null): Promise<OrgMemberFull[]> {
  return listOrgMembers(client)
}

/** Change a user's tier within the caller's org. Throws on failure / not authorized. */
export async function setUserRole(
  client: SupabaseClient,
  userId: string,
  role: ProfileRole,
): Promise<void> {
  const { error } = await client.rpc('admin_set_user_role', { target_user: userId, new_role: role })
  if (error) throw error
}

/** Disable or re-enable a user (service-role edge function bans/unbans + flags them). */
export async function setUserDisabled(
  client: SupabaseClient,
  userId: string,
  disabled: boolean,
): Promise<void> {
  const { error } = await client.functions.invoke('invite-user', {
    body: { action: 'setDisabled', userId, disabled },
  })
  if (error) throw error
}

/** Email-invite a new user into the caller's org (they land as a viewer on accept). */
export async function inviteUser(
  client: SupabaseClient,
  email: string,
  fullName?: string,
): Promise<void> {
  const { error } = await client.functions.invoke('invite-user', {
    body: { action: 'invite', email, fullName: fullName ?? null },
  })
  if (error) throw error
}

/** Send a member Supabase's built-in password-reset email (edge fn re-scopes to org). */
export async function sendPasswordReset(
  client: SupabaseClient,
  userId: string,
): Promise<void> {
  const { error } = await client.functions.invoke('invite-user', {
    body: { action: 'sendPasswordReset', userId },
  })
  if (error) throw error
}

/** Set a member's password directly (service-role edge fn). Admin relays it out-of-band. */
export async function setTempPassword(
  client: SupabaseClient,
  userId: string,
  password: string,
): Promise<void> {
  const { error } = await client.functions.invoke('invite-user', {
    body: { action: 'setTempPassword', userId, password },
  })
  if (error) throw error
}
