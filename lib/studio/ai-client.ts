import type { SupabaseClient } from '@supabase/supabase-js'
import type { Hotspot } from './types'

// Phase 2: thin wrapper over the `generate-demo-steps` Supabase Edge Function,
// which calls Claude (vision) server-side so the Anthropic key never reaches the
// client. The MVP ships a stub function; the client wiring lives here already.

export interface AiStepInput {
  stepId: string
  imageUrl: string
}

export interface AiStepSuggestion {
  stepId: string
  title?: string
  caption?: string
  hotspots?: Hotspot[]
}

export interface GenerateStepsResult {
  steps: AiStepSuggestion[]
}

/**
 * Ask Claude to suggest titles, captions and highlight regions for the given
 * screenshots. Returns an empty list while the Edge Function is still a stub.
 */
export async function generateDemoSteps(
  client: SupabaseClient,
  demoId: string,
  steps: AiStepInput[],
): Promise<GenerateStepsResult> {
  const { data, error } = await client.functions.invoke('generate-demo-steps', {
    body: { demoId, steps },
  })
  if (error) throw error
  return (data as GenerateStepsResult) ?? { steps: [] }
}
