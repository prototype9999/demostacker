import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// In-app notifications for the Org Library certification workflow. Modeled on
// notify-colleague: authenticate the caller with the anon client, re-derive
// authorization and recipients server-side from the database (never from the
// request body), then write the cross-user notification rows with the service
// role. In-app only — no email in v1.
//
//   cert_submitted  — caller must be the submitter → notify the org's admins.
//   cert_reviewed   — caller must be an admin in the item's org → notify the
//                     submitter with the outcome (+ optional review note).
//   folder_request  — caller must belong to an org → notify the org's admins.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface RequestPayload {
  type: 'cert_submitted' | 'cert_reviewed' | 'folder_request'
  itemId?: string
  folderName?: string
  reason?: string | null
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status })

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Unauthorized' }, 401)
    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    const { data: authData } = await anonClient.auth.getUser(authHeader.replace('Bearer ', ''))
    const userId = authData?.user?.id ?? null
    if (!userId) return json({ error: 'Unauthorized' }, 401)

    const body: RequestPayload = await req.json()
    const service = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // Caller's profile — org + role checks and the denormalized actor name.
    const { data: caller } = await service
      .from('profiles')
      .select('organization_id, role, is_superadmin, full_name, email')
      .eq('id', userId)
      .single()
    if (!caller?.organization_id) return json({ error: 'Forbidden' }, 403)
    const actorName = (caller.full_name as string | null)?.trim()
      || (caller.email as string | null)?.split('@')[0]
      || 'A colleague'
    const callerIsAdmin = caller.role === 'admin' || !!caller.is_superadmin

    /** The org's admins (minus the caller) — recipients for admin-facing types. */
    const orgAdmins = async (organizationId: string): Promise<string[]> => {
      const { data } = await service
        .from('profiles')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('role', 'admin')
        .eq('disabled', false)
      return ((data ?? []) as { id: string }[]).map((r) => r.id).filter((id) => id !== userId)
    }

    const insertAll = async (rows: Record<string, unknown>[]): Promise<number> => {
      if (rows.length === 0) return 0
      const { error } = await service.from('notifications').insert(rows)
      if (error) {
        console.error('notification insert error', error)
        return 0
      }
      return rows.length
    }

    if (body.type === 'cert_submitted' || body.type === 'cert_reviewed') {
      if (!body.itemId) return json({ error: 'itemId is required' }, 400)
      const { data: item } = await service
        .from('org_library_items')
        .select('id, organization_id, status, snapshot, note, review_note, submitted_by')
        .eq('id', body.itemId)
        .single()
      if (!item) return json({ error: 'Not found' }, 404)
      const title = ((item.snapshot as Record<string, unknown> | null)?.name as string | undefined) ?? 'Untitled'

      if (body.type === 'cert_submitted') {
        // Only the submitter announces their own submission, to their own org.
        if (item.submitted_by !== userId || item.organization_id !== caller.organization_id) {
          return json({ error: 'Forbidden' }, 403)
        }
        const admins = await orgAdmins(item.organization_id as string)
        const created = await insertAll(
          admins.map((adminId) => ({
            user_id: adminId,
            organization_id: item.organization_id,
            type: 'org_cert_submitted',
            actor_id: userId,
            payload: { actor_name: actorName, title, item_id: item.id, message: item.note ?? null },
          })),
        )
        return json({ success: true, created })
      }

      // cert_reviewed — an admin in the item's org tells the submitter.
      if (!callerIsAdmin || item.organization_id !== caller.organization_id) {
        return json({ error: 'Forbidden' }, 403)
      }
      if (item.submitted_by === userId) return json({ success: true, created: 0 })
      const created = await insertAll([
        {
          user_id: item.submitted_by,
          organization_id: item.organization_id,
          type: 'org_cert_reviewed',
          actor_id: userId,
          payload: {
            title,
            item_id: item.id,
            status: item.status,
            message: item.status === 'rejected' ? item.review_note ?? null : null,
          },
        },
      ])
      return json({ success: true, created })
    }

    if (body.type === 'folder_request') {
      const folderName = (body.folderName ?? '').trim().slice(0, 80)
      if (!folderName) return json({ error: 'folderName is required' }, 400)
      const reason = (body.reason ?? '')?.toString().slice(0, 500) || null
      const admins = await orgAdmins(caller.organization_id as string)
      const created = await insertAll(
        admins.map((adminId) => ({
          user_id: adminId,
          organization_id: caller.organization_id,
          type: 'org_folder_request',
          actor_id: userId,
          payload: { actor_name: actorName, title: folderName, message: reason },
        })),
      )
      return json({ success: true, created })
    }

    return json({ error: 'Unknown type' }, 400)
  } catch (err) {
    console.error('notify-org-library error:', err)
    return json({ error: 'Failed to send notifications' }, 500)
  }
})
