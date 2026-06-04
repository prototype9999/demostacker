import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

// Phase 2: generate step titles, captions and highlight hotspots from screenshots
// using Claude (vision). The Anthropic key stays server-side in Supabase secrets.
//
// This is the MVP STUB: it validates input and returns empty suggestions so the
// client wiring (lib/studio/ai-client.ts) and deploy path exist. Fill in the
// Anthropic call where indicated.

const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? ''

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
