import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Sends share invitations: writes share_recipients rows (service role) and emails
// each recipient a per-recipient tracked link. Modeled on send-roi-report.

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const SITE_URL = Deno.env.get('SITE_URL') ?? 'https://app.demostacker.com'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface RecipientInput {
  email: string
  name?: string
  company?: string
}
interface RequestPayload {
  shareId: string
  recipients?: RecipientInput[]
  message?: string
  /** When true, re-email existing recipients who haven't opened yet (no new rows). */
  resend?: boolean
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
function isEmail(v: unknown): v is string {
  return typeof v === 'string' && EMAIL_RE.test(v)
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string),
  )
}

function buildEmailHtml(title: string, link: string, message?: string): string {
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
      <p style="margin:6px 0 0;color:#9aa4b2;font-size:13px">Someone shared a demo with you</p>
    </div>
    <div style="background:#ffffff;padding:40px">
      <h2 style="margin:0 0 12px;font-size:22px;color:#111">${escapeHtml(title)}</h2>
      ${note}
      <p style="margin:0 0 28px;color:#555;line-height:1.7;font-size:15px">
        Click below to open the interactive walkthrough. No account needed.
      </p>
      <a href="${link}" style="display:inline-block;background:#FA7A05;color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">
        View the demo →
      </a>
    </div>
    <div style="background:#f9f9f9;padding:20px 40px;border-top:1px solid #eee">
      <p style="margin:0;color:#bbb;font-size:11px;line-height:1.6">
        You received this because someone shared content with you on DemoStacker.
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

    const payload: RequestPayload = await req.json()
    const { shareId, recipients, message, resend } = payload
    if (!shareId) return json({ error: 'shareId is required' }, 400)

    const service = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // Authorize: the share must belong to the caller.
    const { data: share, error: shareErr } = await service
      .from('shares')
      .select('id, user_id, title, status')
      .eq('id', shareId)
      .single()
    if (shareErr || !share) return json({ error: 'Share not found' }, 404)
    if (share.user_id !== userId) return json({ error: 'Forbidden' }, 403)

    const title = share.title as string
    const sendTo = async (email: string, token: string) => {
      const link = `${SITE_URL}/s/?token=${token}`
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'DemoStacker <noreply@demostacker.com>',
          to: [email],
          subject: `${title} — shared with you`,
          html: buildEmailHtml(title, link, message),
        }),
      })
      if (res.ok) return true
      console.error('Resend error', res.status, await res.text())
      return false
    }

    let sent = 0

    if (resend) {
      // Nudge: re-email existing recipients who haven't opened yet (no new rows).
      const { data: pending } = await service
        .from('share_recipients')
        .select('email, recipient_token')
        .eq('share_id', shareId)
        .is('first_opened_at', null)
      for (const r of pending ?? []) {
        if (await sendTo(r.email as string, r.recipient_token as string)) sent += 1
      }
      return json({ success: true, sent })
    }

    const valid = (recipients ?? []).filter((r) => isEmail(r?.email))
    if (valid.length === 0) return json({ error: 'No valid recipient emails' }, 400)

    for (const r of valid) {
      // Create the recipient row to obtain a per-recipient token.
      const { data: rec, error: recErr } = await service
        .from('share_recipients')
        .insert({ share_id: shareId, email: r.email, name: r.name ?? null, company: r.company ?? null })
        .select('recipient_token')
        .single()
      if (recErr || !rec) {
        console.error('recipient insert error', recErr)
        continue
      }
      if (await sendTo(r.email, rec.recipient_token as string)) sent += 1
    }

    return json({ success: true, sent })
  } catch (err) {
    console.error('send-share-invite error:', err)
    return json({ error: 'Failed to send invitations' }, 500)
  }
})
