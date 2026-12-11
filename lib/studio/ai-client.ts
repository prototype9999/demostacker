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

/** Steps the AI can read: their screenshot lives in Supabase Storage (the
 *  Cloud function only fetches images from its own project's storage). */
export function aiReadableSteps<T extends { id: string; image_url: string }>(steps: T[]): T[] {
  return steps.filter((s) => /^https:\/\/.+\/storage\/v1\/object\//.test(s.image_url || ''))
}

/**
 * Merge AI suggestions into steps without overwriting the author's work:
 * a title or caption is filled only when empty, and highlights are added
 * only to steps that have no elements yet. Returns the new steps and how
 * many of them changed.
 */
export function applyAiSuggestions<T extends { id: string; title?: string; caption?: string; hotspots: Hotspot[] }>(
  steps: T[],
  suggestions: AiStepSuggestion[],
): { steps: T[]; changed: number } {
  const byId = new Map(suggestions.map((s) => [s.stepId, s]))
  let changed = 0
  const next = steps.map((step) => {
    const s = byId.get(step.id)
    if (!s) return step
    const patch: Partial<T> = {}
    if (!step.title?.trim() && s.title) patch.title = s.title as T['title']
    if (!step.caption?.trim() && s.caption) patch.caption = s.caption as T['caption']
    if (step.hotspots.length === 0 && s.hotspots?.length) {
      patch.hotspots = s.hotspots.map((h) => ({
        id: crypto.randomUUID(),
        type: 'hotspot' as const,
        x: h.x,
        y: h.y,
        w: h.w,
        h: h.h,
      })) as T['hotspots']
    }
    if (Object.keys(patch).length === 0) return step
    changed++
    return { ...step, ...patch }
  })
  return { steps: next, changed }
}
