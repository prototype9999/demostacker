import type { SupabaseClient } from '@supabase/supabase-js'
import type { Hotspot } from './types'

// Thin wrapper over the `generate-demo-steps` Supabase Edge Function. The
// function in this repo is a Community Edition stub (501 AI_NOT_AVAILABLE); the
// real implementation is deployed to DemoStacker Cloud from a private repo.
// Contract: docs/cloud-extensions.md.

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

/** Error codes the AI endpoints return (see docs/cloud-extensions.md). */
export type AiErrorCode = 'AI_NOT_AVAILABLE' | 'AI_NOT_ENTITLED'

export class AiAssistError extends Error {
  constructor(public code: AiErrorCode | 'UNKNOWN', message: string) {
    super(message)
    this.name = 'AiAssistError'
  }
}

/** i18n key to show the user for an AI failure. */
export function aiErrorMessageKey(err: unknown): string {
  if (err instanceof AiAssistError && err.code === 'AI_NOT_AVAILABLE') return 'ai.notAvailable'
  if (err instanceof AiAssistError && err.code === 'AI_NOT_ENTITLED') return 'ai.gate.body'
  return 'ai.failed'
}

/**
 * Ask Claude to suggest titles, captions and highlight regions for the given
 * screenshots. Throws AiAssistError when AI isn't available or entitled.
 */
export async function generateDemoSteps(
  client: SupabaseClient,
  demoId: string,
  steps: AiStepInput[],
): Promise<GenerateStepsResult> {
  const { data, error } = await client.functions.invoke('generate-demo-steps', {
    body: { demoId, steps },
  })
  if (error) {
    // FunctionsHttpError carries the Response in `context`.
    const res = (error as { context?: Response }).context
    const body = res && typeof res.json === 'function' ? await res.json().catch(() => null) : null
    const code = body?.code === 'AI_NOT_AVAILABLE' || body?.code === 'AI_NOT_ENTITLED' ? body.code : 'UNKNOWN'
    throw new AiAssistError(code, body?.error ?? error.message)
  }
  return (data as GenerateStepsResult) ?? { steps: [] }
}
