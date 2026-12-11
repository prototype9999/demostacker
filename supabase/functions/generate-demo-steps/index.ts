import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Community Edition STUB for AI Assist (step titles, captions and hotspots).
//
// The real implementation is proprietary and lives in the private
// `demostacker-cloud` repo, which deploys a function with this same name to the
// DemoStacker Cloud project only. Do not implement AI logic here.
// Contract (request/response/error codes): docs/cloud-extensions.md.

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

    return json(
      { error: 'AI Assist is not available on this deployment. It is part of DemoStacker Cloud.', code: 'AI_NOT_AVAILABLE' },
      501,
    )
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
