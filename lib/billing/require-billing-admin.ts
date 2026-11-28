import { createClient } from '@supabase/supabase-js'
import type { ProfileRole } from '@/lib/org-types'

export type BillingAuthOk = {
  userId: string
  email: string | null
}

export type BillingAuthFail = {
  error: string
  status: number
}

/**
 * Require a signed-in user who may manage billing for `organizationId`:
 * platform superadmin, or org admin of that organization.
 */
export async function requireBillingAdmin(
  req: Request,
  organizationId: string,
): Promise<BillingAuthOk | BillingAuthFail> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anon) {
    return { error: 'Auth is not configured', status: 503 }
  }

  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return { error: 'Authorization Bearer token required', status: 401 }
  }
  const token = authHeader.slice('Bearer '.length).trim()
  if (!token) {
    return { error: 'Authorization Bearer token required', status: 401 }
  }

  const anonClient = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: authData, error: authErr } = await anonClient.auth.getUser(token)
  if (authErr || !authData.user) {
    return { error: 'Invalid or expired session', status: 401 }
  }

  const userId = authData.user.id

  // Profile read via service role so RLS cannot hide the caller's own row.
  if (!serviceKey) {
    return { error: 'Server billing not configured', status: 503 }
  }
  const service = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: profile, error: profileErr } = await service
    .from('profiles')
    .select('organization_id, role, is_superadmin')
    .eq('id', userId)
    .maybeSingle()

  if (profileErr || !profile) {
    return { error: 'Unable to verify profile', status: 403 }
  }

  const allowed =
    !!profile.is_superadmin ||
    (profile.organization_id === organizationId &&
      (profile.role as ProfileRole) === 'admin')

  if (!allowed) {
    return { error: 'Forbidden: org admin or platform owner required', status: 403 }
  }

  return { userId, email: authData.user.email ?? null }
}
