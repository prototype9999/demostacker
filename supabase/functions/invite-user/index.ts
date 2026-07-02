import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Org-admin user management that needs the service role: email-inviting a new user
// into the caller's organization, and disabling/enabling a user (a reversible lock
// that bans the auth account and flips profiles.disabled). Modeled on
// notify-colleague: authenticate the caller, verify they are an admin (or the
// platform owner) of the relevant org, then use the service role to do what the
// caller's own RLS / privileges cannot.

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const SITE_URL = Deno.env.get('SITE_URL') ?? 'https://app.demostacker.com'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface RequestPayload {
  action: 'invite' | 'setDisabled' | 'sendPasswordReset' | 'setTempPassword'
  email?: string
  fullName?: string | null
  userId?: string
  disabled?: boolean
  password?: string
}

// Effectively-forever ban; Supabase needs a finite duration string, so use ~100 years.
const FOREVER = '876000h'

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status })

  try {
    // Require an authenticated caller.
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Unauthorized' }, 401)
    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    const { data: authData } = await anonClient.auth.getUser(authHeader.replace('Bearer ', ''))
    const callerId = authData?.user?.id ?? null
    if (!callerId) return json({ error: 'Unauthorized' }, 401)

    const service = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // Authorize: the caller must be an org admin (or platform owner) and we capture
    // their org so we only ever act within it.
    const { data: caller, error: callerErr } = await service
      .from('profiles')
      .select('organization_id, role, is_superadmin')
      .eq('id', callerId)
      .single()
    if (callerErr || !caller) return json({ error: 'Forbidden' }, 403)
    const isOwner = !!caller.is_superadmin
    if (!isOwner && caller.role !== 'admin') return json({ error: 'Forbidden' }, 403)

    const payload: RequestPayload = await req.json()

    if (payload.action === 'invite') {
      const email = (payload.email ?? '').trim().toLowerCase()
      if (!email) return json({ error: 'email is required' }, 400)
      if (!caller.organization_id) return json({ error: 'No organization' }, 400)

      // Resolve the org's join code so handle_new_user assigns the invitee to this org.
      const { data: org } = await service
        .from('organizations')
        .select('join_code, name')
        .eq('id', caller.organization_id)
        .single()
      if (!org?.join_code) return json({ error: 'No organization' }, 400)

      const { error: inviteErr } = await service.auth.admin.inviteUserByEmail(email, {
        data: { company_code: org.join_code, full_name: payload.fullName ?? '' },
        redirectTo: `${SITE_URL}/login`,
      })
      if (inviteErr) {
        console.error('inviteUserByEmail error', inviteErr)
        return json({ error: inviteErr.message ?? 'Invite failed' }, 400)
      }
      return json({ success: true })
    }

    if (payload.action === 'setDisabled') {
      const userId = payload.userId
      const disabled = !!payload.disabled
      if (!userId) return json({ error: 'userId is required' }, 400)
      if (userId === callerId) return json({ error: 'Cannot disable self' }, 400)

      // The target must be in the caller's org (owner may act across orgs) and never
      // be a platform owner.
      const { data: target } = await service
        .from('profiles')
        .select('organization_id, is_superadmin')
        .eq('id', userId)
        .single()
      if (!target) return json({ error: 'Not found' }, 404)
      if (target.is_superadmin) return json({ error: 'Forbidden' }, 403)
      if (!isOwner && target.organization_id !== caller.organization_id) {
        return json({ error: 'Forbidden' }, 403)
      }

      // Ban (or lift the ban on) the auth account so a disabled user can't log in or
      // refresh a session, then mirror the state on the profile for the roster UI.
      const { error: banErr } = await service.auth.admin.updateUserById(userId, {
        ban_duration: disabled ? FOREVER : 'none',
      })
      if (banErr) {
        console.error('updateUserById error', banErr)
        return json({ error: banErr.message ?? 'Update failed' }, 400)
      }
      const { error: flagErr } = await service.from('profiles').update({ disabled }).eq('id', userId)
      if (flagErr) {
        console.error('profile disabled update error', flagErr)
        return json({ error: 'Update failed' }, 400)
      }
      return json({ success: true })
    }

    // Both password actions target a member of the caller's org; resolve + authorize
    // the target the same way setDisabled does before touching their auth account.
    if (payload.action === 'sendPasswordReset' || payload.action === 'setTempPassword') {
      const userId = payload.userId
      if (!userId) return json({ error: 'userId is required' }, 400)

      const { data: target } = await service
        .from('profiles')
        .select('organization_id, is_superadmin, email')
        .eq('id', userId)
        .single()
      if (!target) return json({ error: 'Not found' }, 404)
      if (target.is_superadmin) return json({ error: 'Forbidden' }, 403)
      if (!isOwner && target.organization_id !== caller.organization_id) {
        return json({ error: 'Forbidden' }, 403)
      }

      if (payload.action === 'sendPasswordReset') {
        if (!target.email) return json({ error: 'User has no email' }, 400)
        // resetPasswordForEmail (not generateLink) actually sends Supabase's built-in
        // recovery email. Trailing slash matches the static export's canonical path.
        const { error: resetErr } = await anonClient.auth.resetPasswordForEmail(target.email, {
          redirectTo: `${SITE_URL.replace(/\/$/, '')}/reset/`,
        })
        if (resetErr) {
          console.error('resetPasswordForEmail error', resetErr)
          return json({ error: resetErr.message ?? 'Reset failed' }, 400)
        }
        return json({ success: true })
      }

      // setTempPassword — service-role password set. Never echo the password back.
      const password = payload.password ?? ''
      if (password.length < 8) return json({ error: 'Password too short' }, 400)
      const { error: pwErr } = await service.auth.admin.updateUserById(userId, { password })
      if (pwErr) {
        console.error('updateUserById password error', pwErr)
        return json({ error: pwErr.message ?? 'Update failed' }, 400)
      }
      return json({ success: true })
    }

    return json({ error: 'Unknown action' }, 400)
  } catch (err) {
    console.error('invite-user error:', err)
    return json({ error: 'Request failed' }, 500)
  }
})

// RESEND_API_KEY is reserved for an optional branded invite email; Supabase already
// sends the built-in invite email via inviteUserByEmail above.
void RESEND_API_KEY
