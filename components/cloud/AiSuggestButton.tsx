'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import type { DemoStep } from '@/lib/studio/types'
import {
  aiErrorMessageKey,
  aiReadableSteps,
  applyAiSuggestions,
  generateDemoSteps,
} from '@/lib/studio/ai-client'
import AiAssistGate from './AiAssistGate'
import { AI_USED_KEY } from './SetupChecklist'

// The Cloud endpoint accepts at most 50 steps per request.
const BATCH = 50

/**
 * "Suggest with AI" for the screenshot editor: asks DemoStacker Cloud for a
 * title, caption and highlights per step, then fills only what's empty (see
 * applyAiSuggestions). Hidden unless the org is entitled to AI Assist.
 */
export default function AiSuggestButton({
  demoId,
  steps,
  activeIndex,
  onApply,
}: {
  demoId: string
  steps: DemoStep[]
  activeIndex: number
  /** Receives the whole merged step list (one undo entry). */
  onApply: (next: DemoStep[]) => void
}) {
  return (
    <AiAssistGate fallback={null}>
      <SuggestMenu demoId={demoId} steps={steps} activeIndex={activeIndex} onApply={onApply} />
    </AiAssistGate>
  )
}

function SuggestMenu({
  demoId,
  steps,
  activeIndex,
  onApply,
}: {
  demoId: string
  steps: DemoStep[]
  activeIndex: number
  onApply: (next: DemoStep[]) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  // Read the latest steps when the request returns, so edits made while the
  // AI was working are merged instead of overwritten.
  const stepsRef = useRef(steps)
  stepsRef.current = steps

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [open])

  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(id)
  }, [notice])

  const run = async (targets: DemoStep[]) => {
    setOpen(false)
    if (!supabase || busy) return
    const readable = aiReadableSteps(targets)
    if (readable.length === 0) {
      setNotice({ text: t('ai.suggest.noImages'), error: true })
      return
    }
    setBusy(true)
    setNotice(null)
    try {
      const suggestions = []
      for (let i = 0; i < readable.length; i += BATCH) {
        const chunk = readable.slice(i, i + BATCH)
        const res = await generateDemoSteps(
          supabase,
          demoId,
          chunk.map((s) => ({ stepId: s.id, imageUrl: s.image_url })),
        )
        suggestions.push(...res.steps)
      }
      const { steps: next, changed } = applyAiSuggestions(stepsRef.current, suggestions)
      if (changed > 0) onApply(next)
      try { localStorage.setItem(AI_USED_KEY, '1') } catch { /* private mode */ }
      setNotice({ text: changed > 0 ? t('ai.suggest.done', { count: changed }) : t('ai.suggest.nothing') })
    } catch (err) {
      setNotice({ text: t(aiErrorMessageKey(err)), error: true })
    } finally {
      setBusy(false)
    }
  }

  const active = steps[activeIndex]

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={busy || steps.length === 0}
        aria-haspopup="menu"
        aria-expanded={open}
        title={t('ai.suggest.hint')}
        className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold disabled:opacity-60"
        style={{ background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z" />
          <path d="M19 15l.8 1.9 1.9.8-1.9.8L19 20.4l-.8-1.9-1.9-.8 1.9-.8z" />
        </svg>
        {busy ? t('ai.suggest.busy') : t('ai.suggest.button')}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute left-0 mt-1 py-1 rounded-lg text-xs"
          style={{ minWidth: 190, background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-md)', zIndex: 50 }}
        >
          <MenuItem disabled={!active} onClick={() => active && run([active])}>
            {t('ai.suggest.thisStep')}
          </MenuItem>
          <MenuItem onClick={() => run(steps)}>{t('ai.suggest.allSteps', { count: steps.length })}</MenuItem>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="absolute left-0 mt-1 px-3 py-2 rounded-lg text-xs"
          style={{
            width: 260,
            background: 'var(--panel)',
            border: '1px solid var(--border)',
            boxShadow: 'var(--sh-sm)',
            color: notice.error ? 'var(--rose)' : 'var(--text-muted)',
          }}
        >
          {notice.text}
        </div>
      )}
    </div>
  )
}

function MenuItem({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      disabled={disabled}
      className="block w-full text-left px-3 py-2 disabled:opacity-50 hover:bg-[var(--surface)]"
      style={{ color: 'var(--text)' }}
    >
      {children}
    </button>
  )
}
