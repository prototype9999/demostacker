import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Replica Mode screen API. The browser extension uploads captured screens here,
// and the editor lists / updates / deletes them. Every call runs as the signed-in
// user (their JWT is forwarded to PostgREST) so row-level security enforces
// ownership — there is no service-role access and no CORS proxy.
//
// Routes (by HTTP method):
//   POST   { demoId, screen:{ id,label,html,capturedAt,baseUrl } }  → create
//   GET    ?demoId=<id>                                             → list
//   PUT    { screenId, html?, label? }                             → update
//   DELETE ?screenId=<id>                                          → delete

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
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

    if (req.method === 'POST') {
      const { demoId, screen } = await req.json()
      // The HTML now usually lives in Storage (screen.html_url); inline html is
      // still accepted for small/legacy captures. Require one of them.
      if (!demoId || !(screen?.html || screen?.html_url)) {
        return json({ error: 'demoId and screen.html or screen.html_url required' }, 400)
      }

      // Append after the current last screen.
      const { count } = await client
        .from('replica_screens')
        .select('id', { count: 'exact', head: true })
        .eq('demo_id', demoId)

      const { data, error } = await client
        .from('replica_screens')
        .insert({
          demo_id: demoId,
          label: screen.label ?? 'Screen',
          html: screen.html ?? '',
          html_url: screen.html_url ?? null,
          position: count ?? 0,
          base_url: screen.baseUrl ?? null,
          captured_at: screen.capturedAt ?? new Date().toISOString(),
        })
        .select('id, label, position, base_url, captured_at, html_url')
        .single()
      if (error) throw error
      return json({ ok: true, screen: data }, 200)
    }

    if (req.method === 'GET') {
      const demoId = url.searchParams.get('demoId')
      if (!demoId) return json({ error: 'demoId required' }, 400)
      const { data, error } = await client
        .from('replica_screens')
        .select('id, label, position, base_url, captured_at, edits, html_url')
        .eq('demo_id', demoId)
        .order('position', { ascending: true })
      if (error) throw error
      return json({ ok: true, screens: data }, 200)
    }

    if (req.method === 'PUT') {
      const { screenId, html, label } = await req.json()
      if (!screenId) return json({ error: 'screenId required' }, 400)
      const patch: Record<string, unknown> = {}
      if (typeof html === 'string') patch.html = html
      if (typeof label === 'string') patch.label = label
      const { error } = await client.from('replica_screens').update(patch).eq('id', screenId)
      if (error) throw error
      return json({ ok: true }, 200)
    }

    if (req.method === 'DELETE') {
      const screenId = url.searchParams.get('screenId')
      if (!screenId) return json({ error: 'screenId required' }, 400)
      const { error } = await client.from('replica_screens').delete().eq('id', screenId)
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
