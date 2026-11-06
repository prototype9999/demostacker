import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface LeadPayload {
  name: string
  email: string
  company: string
  size: string
  sizeLabel: string
  platforms: string[]
  platformLabel: string
  savings: number
  spend: number
  pctBill: number
  consumptionPct: number
  deflectionPct: number
  aiPct: number
  biPct: number
  sensitivityMode: string
  growthRate: number
  yr1: number
  yr2: number
  yr3: number
  total3yr: number
  currency?: string
  productName?: string
  disclaimer?: string
}

interface RequestPayload {
  lead: LeadPayload
  pdfBase64: string
  pdfFilename: string
  salespersonEmail?: string
  /** Booth-share mode: a public /s token authorizes the call instead of a
   *  user JWT. Must resolve to an active booth-hub share whose landing has an
   *  ROI button (hub_snapshot.content.buttons); the lead is stored under the
   *  share's owner, who is also the CC salesperson. */
  shareToken?: string
}

/** Token-mode abuse cap: reports stored per share owner per hour. */
const MAX_TOKEN_LEADS_PER_HOUR = 30

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_PDF_BYTES = 5_000_000 // ~5 MB of base64

function isEmail(v: unknown): v is string {
  return typeof v === 'string' && EMAIL_RE.test(v)
}

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function fmt(n: number, currency = '$'): string {
  const prefix = currency === '¥' ? '¥' : currency
  if (n >= 1_000_000) return prefix + (n / 1_000_000).toFixed(1) + 'M'
  if (n >= 1_000) return prefix + Math.round(n / 1_000) + 'K'
  return prefix + n.toFixed(0)
}

function buildEmailHtml(lead: LeadPayload): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <div style="max-width:600px;margin:32px auto;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08)">
    <!-- Header -->
    <div style="background:#0f0f0f;padding:32px 40px">
      <p style="margin:0;color:#fa660f;font-size:22px;font-weight:800;letter-spacing:-0.5px">DemoStacker</p>
      <p style="margin:6px 0 0;color:#888;font-size:13px">Your Personalised ROI Report</p>
    </div>
    <!-- Body -->
    <div style="background:#ffffff;padding:40px">
      <h2 style="margin:0 0 12px;font-size:24px;color:#111">Hi ${esc(lead.name)},</h2>
      <p style="margin:0 0 24px;color:#555;line-height:1.7;font-size:15px">
        Your savings estimate for <strong>${esc(lead.company)}</strong> is attached.
        It starts from <strong>${fmt(lead.spend, lead.currency)}</strong> ${esc(lead.platformLabel)}:
      </p>

      <!-- Hero savings card -->
      <div style="background:#fff8f4;border:2px solid #fa660f;border-radius:12px;padding:24px;margin-bottom:24px;text-align:center">
        <p style="margin:0 0 4px;font-size:12px;color:#999;text-transform:uppercase;letter-spacing:0.08em">Estimated Year 1 Savings</p>
        <p style="margin:0;font-size:40px;font-weight:900;color:#fa660f">${fmt(lead.yr1, lead.currency)}</p>
      </div>

      <!-- 3-year grid -->
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:24px">
        <div style="background:#f9f9f9;border-radius:8px;padding:16px;text-align:center">
          <p style="margin:0 0 4px;font-size:11px;color:#999;text-transform:uppercase">Year 2</p>
          <p style="margin:0;font-size:20px;font-weight:700;color:#222">${fmt(lead.yr2, lead.currency)}</p>
        </div>
        <div style="background:#f9f9f9;border-radius:8px;padding:16px;text-align:center">
          <p style="margin:0 0 4px;font-size:11px;color:#999;text-transform:uppercase">Year 3</p>
          <p style="margin:0;font-size:20px;font-weight:700;color:#222">${fmt(lead.yr3, lead.currency)}</p>
        </div>
        <div style="background:#0f0f0f;border-radius:8px;padding:16px;text-align:center">
          <p style="margin:0 0 4px;font-size:11px;color:#888;text-transform:uppercase">3-Year Total</p>
          <p style="margin:0;font-size:20px;font-weight:700;color:#fa660f">${fmt(lead.total3yr, lead.currency)}</p>
        </div>
      </div>

      <p style="margin:0 0 24px;color:#555;line-height:1.7;font-size:14px">
        The estimate applies a <strong>${lead.deflectionPct}%</strong> savings rate to the
        <strong>${lead.consumptionPct}%</strong> of spend marked as addressable
        ${lead.productName ? `for <strong>${esc(lead.productName)}</strong>` : ''},
        about <strong>${lead.pctBill.toFixed(1)}%</strong> of the annual amount in year one.
        The attached PDF is the leave-behind.
      </p>

      <a href="https://app.demostacker.com/calculator/" style="display:inline-block;background:#fa660f;color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px">
        Recalculate your savings →
      </a>
    </div>
    <!-- Footer -->
    <div style="background:#f9f9f9;padding:20px 40px;border-top:1px solid #eee">
      <p style="margin:0;color:#bbb;font-size:11px;line-height:1.6">
        ${esc(lead.disclaimer || 'Estimates only. This report is not a guarantee of results.')}
        You received this because someone shared an ROI analysis with you.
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

  try {
    const payload: RequestPayload = await req.json()
    const { lead, pdfBase64, pdfFilename, shareToken } = payload
    let { salespersonEmail } = payload

    const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    let userId: string | null = null

    if (typeof shareToken === 'string' && shareToken) {
      // Booth-share mode: all trust is derived from the token (modeled on
      // notify-hub-question) — it must resolve to an active, unexpired share
      // of a booth-layout hub whose landing includes the ROI Calculator.
      if (!/^[A-Za-z0-9_-]{1,80}$/.test(shareToken)) {
        return new Response(JSON.stringify({ error: 'Share not found' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404,
        })
      }
      const { data: share } = await serviceClient
        .from('shares')
        .select('id, user_id, target_kind, status, expires_at, hub_snapshot')
        .or(`share_token.eq.${shareToken},slug.eq.${shareToken}`)
        .maybeSingle()
      const expired = share?.expires_at && new Date(share.expires_at as string) <= new Date()
      const snap = share?.hub_snapshot as
        | { layout?: string; content?: { buttons?: { target?: string }[] } }
        | null
      const roiOn =
        snap?.layout === 'booth' &&
        Array.isArray(snap.content?.buttons) &&
        snap.content!.buttons!.some((b) => b?.target === 'roi')
      if (!share || share.status !== 'active' || share.target_kind !== 'hub' || expired || !roiOn) {
        return new Response(JSON.stringify({ error: 'Share not found' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404,
        })
      }
      userId = share.user_id as string

      // Hourly cap on stored reports per owner — anonymous viewers can hit this.
      const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
      const { count } = await serviceClient
        .from('leads')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .gte('saved_at', hourAgo)
      if ((count ?? 0) >= MAX_TOKEN_LEADS_PER_HOUR) {
        return new Response(JSON.stringify({ error: 'Too many reports' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 429,
        })
      }

      // The CC salesperson is always the share's owner — never the client's say-so.
      const { data: ownerProfile } = await serviceClient
        .from('profiles')
        .select('email')
        .eq('id', userId)
        .maybeSingle()
      const ownerEmail = ownerProfile?.email
      salespersonEmail = isEmail(ownerEmail) ? ownerEmail : undefined
    } else {
      // Require an authenticated user — the in-app calculator is auth-gated, so
      // the salesperson's JWT is always present. This blocks anonymous abuse of
      // the email/lead pipeline.
      const authHeader = req.headers.get('Authorization')
      if (!authHeader) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401,
        })
      }
      const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
      const { data: authData } = await anonClient.auth.getUser(authHeader.replace('Bearer ', ''))
      userId = authData?.user?.id ?? null
      if (!userId) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401,
        })
      }
    }

    // Input validation.
    if (!lead || !isEmail(lead.email)) {
      return new Response(JSON.stringify({ error: 'A valid recipient email is required' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400,
      })
    }
    if (salespersonEmail !== undefined && !isEmail(salespersonEmail)) {
      return new Response(JSON.stringify({ error: 'Invalid salesperson email' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400,
      })
    }
    if (typeof pdfBase64 !== 'string' || pdfBase64.length > MAX_PDF_BYTES) {
      return new Response(JSON.stringify({ error: 'Report attachment missing or too large' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 413,
      })
    }

    // Persist lead to Supabase using the service-role client (bypasses RLS)
    const { error: dbError } = await serviceClient.from('leads').insert({
      user_id: userId,
      name: lead.name,
      email: lead.email,
      company: lead.company,
      size: lead.size,
      size_label: lead.sizeLabel,
      platforms: lead.platforms,
      platform_label: lead.platformLabel,
      savings: lead.savings,
      spend: lead.spend,
      pct_bill: lead.pctBill,
      consumption_pct: lead.consumptionPct,
      deflection_pct: lead.deflectionPct,
      ai_pct: lead.aiPct,
      bi_pct: lead.biPct,
      sensitivity_mode: lead.sensitivityMode,
      growth_rate: lead.growthRate,
      yr1: lead.yr1,
      yr2: lead.yr2,
      yr3: lead.yr3,
      total3yr: lead.total3yr,
      email_sent: true,
    })
    if (dbError) console.error('DB insert error:', dbError)

    // Send email via Resend
    const resendPayload: Record<string, unknown> = {
      from: 'DemoStacker <noreply@demostacker.com>',
      to: [lead.email],
      subject: `Your ROI Report — ${lead.company}`,
      html: buildEmailHtml(lead),
      attachments: [
        {
          filename: pdfFilename,
          content: pdfBase64,
          content_type: 'application/pdf',
        },
      ],
    }

    if (salespersonEmail) {
      resendPayload.cc = [salespersonEmail]
    }

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(resendPayload),
    })

    if (!resendRes.ok) {
      // Log details server-side; return a generic message to the client.
      console.error('Resend API error', resendRes.status, await resendRes.text())
      return new Response(JSON.stringify({ error: 'Failed to send report' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 502,
      })
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })
  } catch (err) {
    console.error('send-roi-report error:', err)
    return new Response(
      JSON.stringify({ error: 'Failed to send report' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    )
  }
})
