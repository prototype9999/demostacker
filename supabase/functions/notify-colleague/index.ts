import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Writes the in-app notifications for an internal collaboration share and, for any
// recipient who hasn't opted out (profiles.notify_by_email), emails them a heads-up.
// Modeled on send-share-invite: authenticate the caller, then use the service role
// to perform the cross-user writes the recipient's RLS can't.

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const SITE_URL = Deno.env.get('SITE_URL') ?? 'https://app.demostacker.com'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface RequestPayload {
  collabShareIds: string[]
}

const KIND_NOUN: Record<string, string> = { demo: 'demo', stack: 'stack', hub: 'content hub', brand: 'template', library_asset: 'asset' }

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string),
  )
}

function buildEmailHtml(actor: string, kind: string, title: string, link: string, message?: string): string {
  const note = message
    ? `<p style="margin:0 0 24px;color:#555;line-height:1.7;font-size:15px">${escapeHtml(message)}</p>`
    : ''
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <div style="max-width:600px;margin:32px auto;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08)">
    <div style="background:#14213D;padding:32px 40px">
      <p style="margin:0;color:#FA7A05;font-size:22px;font-weight:800;letter-spacing:-0.5px">DemoStacker</p>
      <p style="margin:6px 0 0;color:#9aa4b2;font-size:13px">${escapeHtml(actor)} shared a ${escapeHtml(kind)} with you</p>
    </div>
    <div style="background:#ffffff;padding:40px">
      <h2 style="margin:0 0 12px;font-size:22px;color:#111">${escapeHtml(title)}</h2>
      ${note}
      <p style="margin:0 0 28px;color:#555;line-height:1.7;font-size:15px">
        Open DemoStacker to view it and add it to your workspace.
      </p>
      <a href="${link}" style="display:inline-block;background:#FA7A05;color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">
        Open in DemoStacker →
      </a>
    </div>
    <div style="background:#f9f9f9;padding:20px 40px;border-top:1px solid #eee">
      <p style="margin:0;color:#bbb;font-size:11px;line-height:1.6">
        A colleague shared content with you on DemoStacker. You can turn these emails off in your account settings.
      </p>
    </div>
  </div>
</body>
</html>`
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status })

  try {
    // Require an authenticated caller (the sharer).
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Unauthorized' }, 401)
    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    const { data: authData } = await anonClient.auth.getUser(authHeader.replace('Bearer ', ''))
    const userId = authData?.user?.id ?? null
    if (!userId) return json({ error: 'Unauthorized' }, 401)

    const { collabShareIds }: RequestPayload = await req.json()
    if (!Array.isArray(collabShareIds) || collabShareIds.length === 0) {
      return json({ error: 'collabShareIds is required' }, 400)
    }

    const service = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // Load the shares and authorize: every one must belong to the caller.
    const { data: shares, error: sharesErr } = await service
      .from('collab_shares')
      .select('id, organization_id, sharer_id, recipient_id, target_kind, demo_id, stack_snapshot, brand_profile_id, title, message')
      .in('id', collabShareIds)
    if (sharesErr) return json({ error: 'Failed to load shares' }, 500)
    const owned = (shares ?? []).filter((s) => s.sharer_id === userId)
    if (owned.length === 0) return json({ error: 'Forbidden' }, 403)

    // Resolve the sharer's display name once for the denormalized payload.
    const { data: actorProfile } = await service
      .from('profiles')
      .select('full_name, email')
      .eq('id', userId)
      .single()
    const actorName = (actorProfile?.full_name as string | null)?.trim()
      || (actorProfile?.email as string | null)?.split('@')[0]
      || 'A colleague'

    let created = 0
    let emailed = 0

    for (const s of owned) {
      const kindNoun = KIND_NOUN[s.target_kind as string] ?? 'item'
      const payload: Record<string, unknown> = {
        actor_name: actorName,
        title: s.title,
        target_kind: s.target_kind,
        message: s.message ?? null,
        demo_id: s.demo_id ?? null,
        brand_profile_id: s.brand_profile_id ?? null,
        // Embed the (small) stack snapshot so "Add to my stacks" needs no extra read.
        stack_snapshot: s.target_kind === 'stack' ? s.stack_snapshot : null,
      }

      // In-app delivery is unconditional.
      const { error: notifErr } = await service.from('notifications').insert({
        user_id: s.recipient_id,
        organization_id: s.organization_id,
        type: 'collab_share',
        actor_id: userId,
        collab_share_id: s.id,
        payload,
      })
      if (notifErr) {
        console.error('notification insert error', notifErr)
        continue
      }
      created += 1

      // Email only if the recipient hasn't opted out.
      const { data: recipient } = await service
        .from('profiles')
        .select('email, notify_by_email')
        .eq('id', s.recipient_id)
        .single()
      const email = recipient?.email as string | null
      if (recipient?.notify_by_email && email) {
        // Hub shares are listed on the Content Hub page's Shared tab; demo and
        // library-asset shares live under /studio/demos.
        const link = s.target_kind === 'hub' ? `${SITE_URL}/studio/content` : `${SITE_URL}/studio/demos`
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: 'DemoStacker <noreply@demostacker.com>',
            to: [email],
            subject: `${actorName} shared a ${kindNoun} with you`,
            html: buildEmailHtml(actorName, kindNoun, s.title as string, link, s.message as string | undefined),
          }),
        })
        if (res.ok) emailed += 1
        else console.error('Resend error', res.status, await res.text())
      }
    }

    return json({ success: true, created, emailed })
  } catch (err) {
    console.error('notify-colleague error:', err)
    return json({ error: 'Failed to send notifications' }, 500)
  }
})
