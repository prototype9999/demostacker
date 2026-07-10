import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// First-open alert for shared links: the anonymous viewer's tracker calls this
// once per browser when a share is opened for the first time. All trust is
// derived server-side from the token — the function resolves it to a share (or
// invite recipient), dedupes per viewer, writes the owner's in-app notification
// and, unless the owner opted out (profiles.notify_by_email), emails them.
// It also stamps share_recipients.first_opened_at / last_opened_at, which the
// send-share-invite nudge flow reads to skip recipients who already opened.
// Modeled on notify-colleague.

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const SITE_URL = Deno.env.get('SITE_URL') ?? 'https://app.demostacker.com'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface RequestPayload {
  /** The /s?token= value: a per-recipient token, a share_token, or a slug. */
  token: string
  /** The viewer's tracker session id (localStorage-stable per browser). */
  sessionId: string
  email?: string | null
  viewerName?: string | null
}

const KIND_NOUN: Record<string, string> = { demo: 'demo', stack: 'stack', hub: 'content hub' }

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string),
  )
}

function buildEmailHtml(viewer: string, kind: string, title: string, link: string): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <div style="max-width:600px;margin:32px auto;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08)">
    <div style="background:#14213D;padding:32px 40px">
      <p style="margin:0;color:#FA7A05;font-size:22px;font-weight:800;letter-spacing:-0.5px">DemoStacker</p>
      <p style="margin:6px 0 0;color:#9aa4b2;font-size:13px">First open on a ${escapeHtml(kind)} you shared</p>
    </div>
    <div style="background:#ffffff;padding:40px">
      <h2 style="margin:0 0 12px;font-size:22px;color:#111">${escapeHtml(viewer)} just opened &ldquo;${escapeHtml(title)}&rdquo;</h2>
      <p style="margin:0 0 28px;color:#555;line-height:1.7;font-size:15px">
        They're looking at it right now — a great moment to follow up. See what they viewed and how long they stayed in Analytics.
      </p>
      <a href="${link}" style="display:inline-block;background:#FA7A05;color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">
        View in Analytics →
      </a>
    </div>
    <div style="background:#f9f9f9;padding:20px 40px;border-top:1px solid #eee">
      <p style="margin:0;color:#bbb;font-size:11px;line-height:1.6">
        You get this alert the first time a viewer opens a link you shared. Turn alerts off per share in Analytics, or all emails off in your account settings.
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
    const { token, sessionId, email, viewerName }: RequestPayload = await req.json()
    if (!token || typeof token !== 'string' || !sessionId || typeof sessionId !== 'string') {
      return json({ error: 'token and sessionId are required' }, 400)
    }
    // Tokens are hex/uuid, slugs are [a-z0-9-]; anything else can't match and
    // would only complicate the PostgREST or() filter below.
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(token)) return json({ error: 'Share not found' }, 404)

    const service = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    const shareCols = 'id, user_id, title, target_kind, status, notify_on_first_open'

    // Resolve the token: per-recipient invite token first, then public link
    // (share_token or custom slug) — mirrors resolveShare on the client.
    let recipient: { id: string; email: string | null; name: string | null } | null = null
    let share: Record<string, unknown> | null = null

    const { data: recRow } = await service
      .from('share_recipients')
      .select(`id, email, name, first_opened_at, share_id, shares!inner(${shareCols})`)
      .eq('recipient_token', token)
      .maybeSingle()

    if (recRow) {
      recipient = { id: recRow.id as string, email: (recRow.email as string) ?? null, name: (recRow.name as string) ?? null }
      share = (Array.isArray(recRow.shares) ? recRow.shares[0] : recRow.shares) as Record<string, unknown>
    } else {
      const { data: shareRow } = await service
        .from('shares')
        .select(shareCols)
        .or(`share_token.eq.${token},slug.eq.${token}`)
        .maybeSingle()
      share = shareRow as Record<string, unknown> | null
    }

    if (!share || share.status !== 'active') return json({ error: 'Share not found' }, 404)
    const shareId = share.id as string
    const ownerId = share.user_id as string

    // Per-viewer dedupe. Invite recipients use first_opened_at as the ledger
    // (also fixes the nudge filter); public viewers use the notification row
    // itself — this function is the only writer of the share_first_open type.
    if (recipient) {
      const now = new Date().toISOString()
      if (recRow?.first_opened_at) {
        await service.from('share_recipients').update({ last_opened_at: now }).eq('id', recipient.id)
        return json({ skipped: 'already-opened' })
      }
      await service
        .from('share_recipients')
        .update({ first_opened_at: now, last_opened_at: now })
        .eq('id', recipient.id)
    } else {
      const { data: existing } = await service
        .from('notifications')
        .select('id')
        .eq('user_id', ownerId)
        .eq('type', 'share_first_open')
        .eq('payload->>share_id', shareId)
        .eq('payload->>viewer_key', sessionId)
        .limit(1)
        .maybeSingle()
      if (existing) return json({ skipped: 'already-opened' })
    }

    // The per-share alert switch (checked after the ledger stamping above so
    // first_opened_at stays accurate even while alerts are off).
    if (share.notify_on_first_open === false) return json({ skipped: 'alerts-off' })

    const viewerLabel = recipient?.name || recipient?.email || viewerName || email || null

    const { data: ownerProfile } = await service
      .from('profiles')
      .select('email, notify_by_email, organization_id')
      .eq('id', ownerId)
      .maybeSingle()

    const { error: notifErr } = await service.from('notifications').insert({
      user_id: ownerId,
      organization_id: ownerProfile?.organization_id ?? null,
      type: 'share_first_open',
      actor_id: null,
      collab_share_id: null,
      payload: {
        title: share.title,
        share_id: shareId,
        target_kind: share.target_kind,
        viewer_label: viewerLabel,
        viewer_key: recipient?.id ?? sessionId,
      },
    })
    if (notifErr) {
      console.error('notification insert error', notifErr)
      return json({ error: 'Failed to record notification' }, 500)
    }

    let emailed = false
    const ownerEmail = ownerProfile?.email as string | null
    if (ownerProfile?.notify_by_email && ownerEmail) {
      const kindNoun = KIND_NOUN[share.target_kind as string] ?? 'link'
      const link = `${SITE_URL}/studio/analytics?share=${shareId}`
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'DemoStacker <noreply@demostacker.com>',
          to: [ownerEmail],
          subject: `${viewerLabel ?? 'Someone'} just opened "${share.title}"`,
          html: buildEmailHtml(viewerLabel ?? 'Someone', kindNoun, share.title as string, link),
        }),
      })
      if (res.ok) emailed = true
      else console.error('Resend error', res.status, await res.text())
    }

    return json({ success: true, emailed })
  } catch (err) {
    console.error('notify-first-open error:', err)
    return json({ error: 'Failed to process first open' }, 500)
  }
})
