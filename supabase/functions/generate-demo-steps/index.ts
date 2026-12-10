import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Phase 2: generate step titles, captions and highlight hotspots from screenshots
// using Claude (vision). The Anthropic key stays server-side in Supabase secrets.
//
// This is the MVP STUB: it validates input and returns empty suggestions so the
// client wiring (lib/studio/ai-client.ts) and deploy path exist. Fill in the
// Anthropic call where indicated.

const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? ''
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? ''

/**
 * AI Assist entitlement, checked server-side as the caller (auth.uid()):
 *   - Cloud trial / paid plans (my_entitlements().ai), or
 *   - `unlimited` orgs (self-host / legacy / enterprise) with the org's
 *     `aiAssist` feature flag switched on by the platform owner.
 * A pre-migration database (no my_entitlements RPC) falls back to the flag.
 */
async function aiEntitled(authHeader: string | null): Promise<boolean> {
  if (!authHeader || !SUPABASE_URL || !SUPABASE_ANON_KEY) return false
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData } = await client.auth.getUser(authHeader.replace('Bearer ', ''))
  if (!userData?.user) return false

  const { data: ent, error } = await client.rpc('my_entitlements')
  if (!error && ent) {
    if (ent.ai === true) return true
    if (ent.plan !== 'unlimited') return false
  }
  const { data: profile } = await client
    .from('profiles')
    .select('is_superadmin, organizations(features)')
    .eq('id', userData.user.id)
    .maybeSingle()
  const features = (profile?.organizations as { features?: Record<string, boolean> } | null)?.features
  return !!profile?.is_superadmin || !!features?.aiAssist
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface StepInput {
  stepId: string
  imageUrl: string
}

interface RequestPayload {
  demoId: string
  steps: StepInput[]
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    if (!(await aiEntitled(req.headers.get('Authorization')))) {
      return json({ error: 'AI Assist requires a DemoStacker Cloud trial or paid plan.', code: 'AI_NOT_ENTITLED' }, 403)
    }

    const { steps } = (await req.json()) as RequestPayload
    if (!Array.isArray(steps)) {
      return json({ error: 'steps[] required' }, 400)
    }

    // ── TODO (Phase 2): call Anthropic ────────────────────────────────────────
    // For each step, send the screenshot (by URL) to a vision-capable Claude model
    // and ask for: a short title, a one-sentence caption, and 1–3 highlight regions
    // as normalized rects { x, y, w, h } in 0..1. Map the response into the
    // AiStepSuggestion shape below. Use ANTHROPIC_API_KEY for auth.
    const _hasKey = ANTHROPIC_API_KEY.length > 0

    const suggestions = steps.map((s) => ({
      stepId: s.stepId,
      title: undefined,
      caption: undefined,
      hotspots: [] as unknown[],
    }))

    return json({ steps: suggestions }, 200)
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unknown error' }, 500)
  }
})

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}
