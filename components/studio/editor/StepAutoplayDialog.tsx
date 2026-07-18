'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import Modal from '@/components/ui/Modal'
import type { DemoStep } from '@/lib/studio/types'

export type StepAutoplayMode = 'inherit' | 'on' | 'off'

/** What the dialog hands back: the per-step override plus the delay.
 *  `hold` — number = set, null = clear (Auto), undefined = leave untouched. */
export interface StepAutoplayPatch {
  autoplay: boolean | undefined
  hold?: number | null
}

/** Immutably apply a dialog patch to one step's `clip` metadata. */
export function applyAutoplayPatch(step: DemoStep, patch: StepAutoplayPatch): DemoStep {
  const clip = { ...(step.clip ?? {}) }
  if (patch.autoplay === undefined) delete clip.autoplay
  else clip.autoplay = patch.autoplay
  if (patch.hold !== undefined) {
    if (patch.hold === null) delete clip.hold
    else clip.hold = patch.hold
  }
  return { ...step, clip: Object.keys(clip).length === 0 ? undefined : clip }
}

/** Menu sub-label for a step's current autoplay state (e.g. "On · 2s"). */
export function autoplaySummary(step: DemoStep, t: (k: string) => string): string {
  const ap = step.clip?.autoplay
  if (ap == null) return t('studio.apInherit')
  if (!ap) return t('studio.apOff')
  const hold = step.clip?.hold
  return hold != null ? `${t('studio.apOn')} · ${hold}s` : t('studio.apOn')
}

/**
 * Per-step autoplay settings, opened from the step card's "⋯" menu (all demo
 * types). Nothing is applied until Save — the editor then patches the step (or
 * every step, with "apply to all") through its normal dirty→Save flow.
 */
export default function StepAutoplayDialog({
  step,
  onSave,
  onClose,
}: {
  step: DemoStep
  onSave: (patch: StepAutoplayPatch, applyAll: boolean) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const isClip = step.media_kind === 'clip' && !!step.clip?.src
  const [mode, setMode] = useState<StepAutoplayMode>(
    step.clip?.autoplay == null ? 'inherit' : step.clip.autoplay ? 'on' : 'off',
  )
  const [custom, setCustom] = useState(step.clip?.hold != null)
  const [secs, setSecs] = useState<string>(`${step.clip?.hold ?? (isClip ? 1 : 3)}`)
  const [applyAll, setApplyAll] = useState(false)

  const save = () => {
    const n = parseFloat(secs)
    const clamped = Number.isFinite(n) ? Math.min(120, Math.max(isClip ? 0 : 0.5, n)) : null
    onSave(
      {
        autoplay: mode === 'inherit' ? undefined : mode === 'on',
        // Delay untouched while Off (it also drives a still's timeline length).
        ...(mode === 'off' ? {} : { hold: custom && clamped != null ? clamped : null }),
      },
      applyAll,
    )
    onClose()
  }

  const seg = (active: boolean): React.CSSProperties => ({
    background: active ? 'var(--panel)' : 'transparent',
    color: active ? 'var(--text)' : 'var(--text-muted)',
    boxShadow: active ? 'var(--sh-sm)' : 'none',
  })

  return (
    <Modal open onClose={onClose} maxWidth={440} title={t('studio.stepAutoplayTitle')} subtitle={t('studio.stepAutoplaySub')}>
      <div className="flex flex-col gap-4">
        {/* Inherit / On / Off */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          {(['inherit', 'on', 'off'] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} className="py-1.5 rounded-md text-[12.5px] font-bold" style={seg(mode === m)}>
              {m === 'inherit' ? t('studio.apInherit') : m === 'on' ? t('studio.apOn') : t('studio.apOff')}
            </button>
          ))}
        </div>

        {mode !== 'off' && (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-3">
              <span className="text-[12px] font-bold w-12" style={{ color: 'var(--text-muted)' }}>{t('studio.apDelay')}</span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg flex-1" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <button onClick={() => setCustom(false)} className="py-1 rounded-md text-[12px] font-bold" style={seg(!custom)}>{t('studio.apAuto')}</button>
                <button onClick={() => setCustom(true)} className="py-1 rounded-md text-[12px] font-bold" style={seg(custom)}>{t('studio.apCustom')}</button>
              </div>
            </div>
            {custom && (
              <div className="flex items-center gap-2">
                <span className="text-[12px] font-bold w-12" style={{ color: 'var(--text-muted)' }}>{t('studio.apAfter')}</span>
                <input
                  type="number"
                  min={isClip ? 0 : 0.5}
                  max={120}
                  step={0.5}
                  value={secs}
                  onChange={(e) => setSecs(e.target.value)}
                  className="w-20 px-2 py-1.5 rounded-lg text-[13px] font-semibold text-center"
                  style={{ background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
                />
                <span className="text-[12px] font-semibold" style={{ color: 'var(--text-muted)' }}>{t('studio.apSecs')}</span>
              </div>
            )}
            <p className="text-[11px] leading-relaxed m-0" style={{ color: 'var(--text-muted)' }}>
              {isClip ? t('studio.apClipHint') : t('studio.apStillHint')}
            </p>
          </div>
        )}

        <label className="flex items-center gap-2 text-[12.5px] font-semibold cursor-pointer select-none" style={{ color: 'var(--text)' }}>
          <input type="checkbox" checked={applyAll} onChange={(e) => setApplyAll(e.target.checked)} className="w-4 h-4 accent-[var(--primary)]" />
          {t('studio.apApplyAll')}
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-[13px] font-bold" style={{ background: 'transparent', color: 'var(--text)', border: '1px solid var(--border)' }}>
            {t('studio.cancel')}
          </button>
          <button onClick={save} className="px-4 py-2 rounded-lg text-[13px] font-bold text-white" style={{ background: 'var(--primary)', boxShadow: 'var(--sh-primary)' }}>
            {t('studio.save')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
