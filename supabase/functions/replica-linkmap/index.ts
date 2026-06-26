import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Replica Mode link map + Personalize variables (one row per demo). Runs as the
// signed-in user so RLS enforces ownership.
//
//   GET ?demoId=<id>                       → { map, variables }
//   PUT { demoId, map?, variables? }       → upsert

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Missing Authorization header' }, 401)

  const client = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: authHeader } } },
  )

  try {
    const url = new URL(req.url)

    if (req.method === 'GET') {
      const demoId = url.searchParams.get('demoId')
      if (!demoId) return json({ error: 'demoId required' }, 400)
      const { data } = await client
        .from('replica_linkmaps')
        .select('map, variables')
        .eq('demo_id', demoId)
        .single()
      return json({ ok: true, map: data?.map ?? {}, variables: data?.variables ?? [] }, 200)
    }

    if (req.method === 'PUT') {
      const { demoId, map, variables } = await req.json()
      if (!demoId) return json({ error: 'demoId required' }, 400)
      const patch: Record<string, unknown> = { demo_id: demoId, updated_at: new Date().toISOString() }
      if (map !== undefined) patch.map = map
      if (variables !== undefined) patch.variables = variables
      const { error } = await client.from('replica_linkmaps').upsert(patch, { onConflict: 'demo_id' })
      if (error) throw error
      return json({ ok: true }, 200)
    }

    return json({ error: 'Method not allowed' }, 405)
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
