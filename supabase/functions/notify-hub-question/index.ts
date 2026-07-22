import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Ask-a-question submissions from a shared content hub: the anonymous viewer's
// popup form calls this with the share token and the question text. All trust
// is derived server-side from the token — the function resolves it to an
// active hub share, rate-limits, writes the owner's in-app notification
// (type 'hub_question') and, unless the owner opted out
// (profiles.notify_by_email), emails them with reply-to set to the viewer.
// Identity (name/email) is whatever the share gate captured — it is passed
// through, never requested by the form; ungated viewers submit anonymously.
// Abuse posture (v1): per-viewer and per-share hourly caps below. A viewer
// rotating sessionIds can still reach the per-share cap; accepted for now
// since submissions only ever reach the share's owner.
// Modeled on notify-first-open.

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const SITE_URL = Deno.env.get('SITE_URL') ?? 'https://app.demostacker.com'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

/** Mirrors MAX_QUESTION_CHARS in components/studio/hub/QuestionForm.tsx. */
const MAX_QUESTION_CHARS = 2000
const MAX_PER_VIEWER_PER_HOUR = 5
const MAX_PER_SHARE_PER_HOUR = 30

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface RequestPayload {
  /** The /s?token= value: a per-recipient token, a share_token, or a slug. */
  token: string
  /** The viewer's tracker session id (localStorage-stable per browser). */
  sessionId?: string | null
  /** Gate/invite identity when the share collects it; null = anonymous. */
  name?: string | null
  email?: string | null
  question: string
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string),
  )
}

function buildEmailHtml(
  viewer: string,
  viewerEmail: string | null,
  title: string,
  question: string,
  analyticsLink: string,
): string {
  const replyBtn = viewerEmail
    ? `<a href="mailto:${escapeHtml(viewerEmail)}?subject=${encodeURIComponent(`Re: your question on "${title}"`)}" style="display:inline-block;background:#FA7A05;color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px;margin-right:12px">Reply to ${escapeHtml(viewer)} →</a>`
    : ''
  const identityLine = viewerEmail
    ? `${escapeHtml(viewer)} (<a href="mailto:${escapeHtml(viewerEmail)}" style="color:#FA7A05">${escapeHtml(viewerEmail)}</a>)`
    : 'An anonymous visitor'
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <div style="max-width:600px;margin:32px auto;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08)">
    <div style="background:#14213D;padding:32px 40px">
      <p style="margin:0;color:#FA7A05;font-size:22px;font-weight:800;letter-spacing:-0.5px">DemoStacker</p>
      <p style="margin:6px 0 0;color:#9aa4b2;font-size:13px">New question on a content hub you shared</p>
    </div>
    <div style="background:#ffffff;padding:40px">
      <h2 style="margin:0 0 12px;font-size:22px;color:#111">New question on &ldquo;${escapeHtml(title)}&rdquo;</h2>
      <p style="margin:0 0 16px;color:#555;line-height:1.7;font-size:15px">${identityLine} asked:</p>
      <blockquote style="margin:0 0 28px;padding:16px 20px;border-left:4px solid #FA7A05;background:#faf7f2;border-radius:0 8px 8px 0;color:#333;line-height:1.7;font-size:15px;white-space:pre-wrap">${escapeHtml(question)}</blockquote>
      ${replyBtn}
      <a href="${analyticsLink}" style="display:inline-block;background:#14213D;color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">View in Analytics →</a>
    </div>
    <div style="background:#f9f9f9;padding:20px 40px;border-top:1px solid #eee">
      <p style="margin:0;color:#bbb;font-size:11px;line-height:1.6">
        You get this when a viewer sends a question from a content hub you shared. Turn all emails off in your account settings.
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
    const { token, sessionId, name, email, question }: RequestPayload = await req.json()
    if (!token || typeof token !== 'string' || typeof question !== 'string') {
      return json({ error: 'token and question are required' }, 400)
    }
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(token)) return json({ error: 'Share not found' }, 404)

    const trimmed = question.trim()
    if (!trimmed || trimmed.length > MAX_QUESTION_CHARS) return json({ error: 'Invalid question' }, 400)
    const cleanEmail = typeof email === 'string' && EMAIL_RE.test(email.trim()) ? email.trim() : null
    const cleanName =
      typeof name === 'string' && name.trim() ? name.trim().slice(0, 120) : null

    const service = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    const shareCols = 'id, user_id, title, target_kind, status'

    // Resolve the token: per-recipient invite token first, then public link
    // (share_token or custom slug) — mirrors resolveShare on the client.
    let recipient: { id: string; email: string | null; name: string | null } | null = null
    let share: Record<string, unknown> | null = null

    const { data: recRow } = await service
      .from('share_recipients')
      .select(`id, email, name, share_id, shares!inner(${shareCols})`)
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

    if (!share || share.status !== 'active' || share.target_kind !== 'hub') {
      return json({ error: 'Share not found' }, 404)
    }
    const shareId = share.id as string
    const ownerId = share.user_id as string

    // Hourly caps: per viewer (recipient id / tracker session) and per share.
    const viewerKey = recipient?.id ?? (typeof sessionId === 'string' && sessionId ? sessionId : 'anon')
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    const { count: viewerCount } = await service
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', ownerId)
      .eq('type', 'hub_question')
      .eq('payload->>share_id', shareId)
      .eq('payload->>viewer_key', viewerKey)
      .gte('created_at', hourAgo)
    if ((viewerCount ?? 0) >= MAX_PER_VIEWER_PER_HOUR) return json({ error: 'Too many questions' }, 429)
    const { count: shareCount } = await service
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', ownerId)
      .eq('type', 'hub_question')
      .eq('payload->>share_id', shareId)
      .gte('created_at', hourAgo)
    if ((shareCount ?? 0) >= MAX_PER_SHARE_PER_HOUR) return json({ error: 'Too many questions' }, 429)

    // Gate identity wins over whatever the client passed alongside it.
    const viewerEmail = recipient?.email ?? cleanEmail
    const viewerName = recipient?.name ?? cleanName
    const viewerLabel = viewerName || viewerEmail || null

    const { data: ownerProfile } = await service
      .from('profiles')
      .select('email, notify_by_email, organization_id')
      .eq('id', ownerId)
      .maybeSingle()

    const { error: notifErr } = await service.from('notifications').insert({
      user_id: ownerId,
      organization_id: ownerProfile?.organization_id ?? null,
      type: 'hub_question',
      actor_id: null,
      collab_share_id: null,
      payload: {
        title: share.title,
        share_id: shareId,
        target_kind: share.target_kind,
        viewer_label: viewerLabel,
        viewer_email: viewerEmail,
        viewer_key: viewerKey,
        message: trimmed,
      },
    })
    if (notifErr) {
      console.error('notification insert error', notifErr)
      return json({ error: 'Failed to record question' }, 500)
    }

    let emailed = false
    const ownerEmail = ownerProfile?.email as string | null
    if (ownerProfile?.notify_by_email && ownerEmail) {
      const link = `${SITE_URL}/studio/analytics?share=${shareId}`
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'DemoStacker <noreply@demostacker.com>',
          to: [ownerEmail],
          ...(viewerEmail ? { reply_to: viewerEmail } : {}),
          subject: `New question on "${share.title}"`,
          html: buildEmailHtml(viewerLabel ?? 'A visitor', viewerEmail, share.title as string, trimmed, link),
        }),
      })
      if (res.ok) emailed = true
      else console.error('Resend error', res.status, await res.text())
    }

    return json({ success: true, emailed })
  } catch (err) {
    console.error('notify-hub-question error:', err)
    return json({ error: 'Failed to process question' }, 500)
  }
})
