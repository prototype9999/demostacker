'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import Modal from '@/components/ui/Modal'
import type { Demo } from '@/lib/studio/types'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import { StylePicker, Swatches } from '@/components/studio/editor/PropertiesPanel'
import ManageThemesDialog from '@/components/studio/editor/ManageThemesDialog'
import StylePreview from '@/components/studio/editor/StylePreview'

const FIELD_LABEL = { color: 'var(--text-dim)' } as const
const FIELD_STYLE = {
  background: 'var(--input-bg)', border: '1px solid var(--border)', color: 'var(--text)',
} as const

/** Curated share-page backdrops: soft tints + dark tones. */
const SHARE_BGS = ['#F4F5F7', '#FFF7ED', '#EEF2FF', '#ECFDF5', '#FCE7F3', '#14213D', '#0B1220', '#1E1B4B']

/**
 * Demo settings popup (gear icon in the editor top bar). Two tabs: General
 * (title, description, tags, behaviour toggles) and Style (demo-wide default
 * element accent + beacon style; elements without their own styling inherit
 * it). Fields live-patch the editor's demo state via `onPatchMeta`, so edits
 * flow through the one dirty→Save path and participate in undo — there is no
 * second write path.
 */
export default function DemoSettingsDialog({
  demo,
  open,
  onClose,
  onPatchMeta,
  onApplyStyleToAll,
}: {
  demo: Demo
  open: boolean
  onClose: () => void
  onPatchMeta: (patch: Partial<Pick<Demo, 'title' | 'description' | 'tags' | 'tour' | 'autoplay' | 'style'>>) => void
  /** Clears per-element color/beacon overrides so every element follows the demo style. */
  onApplyStyleToAll?: () => void
}) {
  const { t } = useTranslation()
  const { user } = useStudioAuth()
  const [tab, setTab] = useState<'general' | 'style'>('general')
  const [themesOpen, setThemesOpen] = useState(false)
  const [hexInput, setHexInput] = useState('')
  // Only the tag being typed is local state; committed chips patch immediately.
  const [tagInput, setTagInput] = useState('')
  const tags = demo.tags ?? []

  const commitHex = () => {
    const m = hexInput.trim().match(/^#?([0-9a-fA-F]{6})$/)
    if (m) onPatchMeta({ style: { ...demo.style, shareBg: `#${m[1].toUpperCase()}` } })
    setHexInput('')
  }

  const commitTag = () => {
    const tag = tagInput.trim().replace(/,+$/, '')
    setTagInput('')
    if (!tag) return
    if (tags.some((x) => x.toLowerCase() === tag.toLowerCase())) return
    onPatchMeta({ tags: [...tags, tag] })
  }
  const onTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      commitTag()
    } else if (e.key === 'Backspace' && tagInput === '' && tags.length > 0) {
      onPatchMeta({ tags: tags.slice(0, -1) })
    }
  }

  if (!open) return null

  return (
    <Modal open onClose={onClose} maxWidth={tab === 'style' ? 860 : 520} title={t('studio.demoSettings')} subtitle={t('studio.demoSettingsSub')}>
      <div className="flex flex-col gap-4">
        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          {(['general', 'style'] as const).map((tb) => (
            <button
              key={tb}
              onClick={() => setTab(tb)}
              className="py-1.5 rounded-md text-[12.5px] font-bold"
              style={{
                background: tab === tb ? 'var(--panel)' : 'transparent',
                color: tab === tb ? 'var(--text)' : 'var(--text-muted)',
                boxShadow: tab === tb ? 'var(--sh-sm)' : 'none',
              }}
            >
              {tb === 'general' ? t('studio.settingsTabGeneral') : t('studio.settingsTabStyle')}
            </button>
          ))}
        </div>

        {tab === 'style' && (
          <div className="flex gap-5 items-start">
          <div className="flex flex-col gap-4 flex-1 min-w-0">
            <p className="text-[12px] -mt-1" style={{ color: 'var(--text-muted)', lineHeight: 1.5 }}>
              {t('studio.styleDefaultsHint')}
            </p>
            {user && (
              <button
                type="button"
                onClick={() => setThemesOpen(true)}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left"
                style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}
              >
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold" style={{ color: 'var(--text)' }}>{t('studio.demoThemes')}</span>
                  <span className="block text-[11.5px]" style={{ color: 'var(--text-muted)' }}>{t('studio.demoThemesSub')}</span>
                </span>
                <span className="flex items-center gap-1 text-[12.5px] font-semibold shrink-0" style={{ color: 'var(--primary-ink)' }}>
                  {t('studio.themesConfigure')}
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
                </span>
              </button>
            )}
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={FIELD_LABEL}>{t('studio.beaconColor')}</span>
              <div className="px-3 py-2.5 rounded-lg" style={FIELD_STYLE}>
                <Swatches
                  value={demo.style?.color ?? '#FA7A05'}
                  onChange={(color) => onPatchMeta({ style: { ...demo.style, color } })}
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={FIELD_LABEL}>{t('studio.beaconStyle')}</span>
              <StylePicker
                value={demo.style?.beaconStyle ?? 'pulse'}
                accent={demo.style?.color ?? '#FA7A05'}
                onChange={(beaconStyle) => onPatchMeta({ style: { ...demo.style, beaconStyle } })}
              />
            </div>
            <BehaviourToggle
              label={t('studio.browserFrame')}
              sub={t('studio.browserFrameSub')}
              checked={demo.style?.frame === 'browser'}
              onChange={(v) => onPatchMeta({ style: { ...demo.style, frame: v ? 'browser' : undefined } })}
            />
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={FIELD_LABEL}>{t('studio.playerView')}</span>
              <div className="px-3 py-2.5 rounded-lg flex flex-col gap-2" style={FIELD_STYLE}>
                <div className="flex gap-1 p-1 rounded-md" style={{ background: 'var(--surface)' }}>
                  {([
                    { v: 'buttons', label: t('studio.playerNavButtons') },
                    { v: 'progress', label: t('studio.playerNavProgress') },
                  ] as const).map(({ v, label }) => {
                    const on = (demo.style?.playerNav ?? 'buttons') === v
                    return (
                      <button
                        key={v}
                        onClick={() => onPatchMeta({ style: { ...demo.style, playerNav: v === 'progress' ? 'progress' : undefined } })}
                        aria-pressed={on}
                        className="flex-1 py-1.5 rounded text-[12px] font-semibold"
                        style={{ background: on ? 'var(--panel)' : 'transparent', color: on ? 'var(--text)' : 'var(--text-muted)', boxShadow: on ? 'var(--sh-sm)' : 'none' }}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
                <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>{t('studio.playerViewSub')}</span>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={FIELD_LABEL}>{t('studio.shareBg')}</span>
              <div className="px-3 py-2.5 rounded-lg flex flex-col gap-2" style={FIELD_STYLE}>
                <div className="flex items-center gap-2 flex-wrap">
                  {/* auto chip clears the custom backdrop */}
                  <button
                    onClick={() => onPatchMeta({ style: { ...demo.style, shareBg: undefined } })}
                    className="w-6 h-6 rounded-full overflow-hidden"
                    aria-label="auto"
                    style={{
                      border: !demo.style?.shareBg ? '2px solid var(--text)' : '2px solid var(--border)',
                      background: 'repeating-linear-gradient(45deg, var(--surface), var(--surface) 3px, var(--panel) 3px, var(--panel) 6px)',
                    }}
                  />
                  {SHARE_BGS.map((c) => {
                    const on = (demo.style?.shareBg ?? '').toLowerCase() === c.toLowerCase()
                    return (
                      <button
                        key={c}
                        onClick={() => onPatchMeta({ style: { ...demo.style, shareBg: c } })}
                        className="w-6 h-6 rounded-full"
                        aria-label={c}
                        style={{ background: c, border: on ? '2px solid var(--text)' : '2px solid var(--border)' }}
                      />
                    )
                  })}
                </div>
                <input
                  className="w-full px-2.5 py-1.5 rounded-md text-[12.5px] mono"
                  style={FIELD_STYLE}
                  value={hexInput}
                  placeholder={demo.style?.shareBg ?? t('studio.shareBgCustom')}
                  onChange={(e) => setHexInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') commitHex() }}
                  onBlur={commitHex}
                />
              </div>
            </div>
            {onApplyStyleToAll && (
              <button
                type="button"
                onClick={onApplyStyleToAll}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left"
                style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}
              >
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold" style={{ color: 'var(--text)' }}>{t('studio.styleApplyAll')}</span>
                  <span className="block text-[11.5px]" style={{ color: 'var(--text-muted)' }}>{t('studio.styleApplyAllSub')}</span>
                </span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--text-muted)' }}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </button>
            )}
            <div className="flex justify-end mt-1">
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
                style={{ background: 'var(--primary)', boxShadow: 'var(--sh-primary)' }}
              >
                {t('studio.done')}
              </button>
            </div>
          </div>
          <StylePreview style={demo.style} />
          </div>
        )}

        {tab === 'general' && (
        <>
        <label className="flex flex-col gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em]" style={FIELD_LABEL}>
          {t('studio.demoTitle')}
          <input
            value={demo.title}
            onChange={(e) => onPatchMeta({ title: e.target.value })}
            className="w-full px-3 py-2 rounded-lg text-sm font-normal normal-case tracking-normal outline-none"
            style={FIELD_STYLE}
          />
        </label>

        <label className="flex flex-col gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em]" style={FIELD_LABEL}>
          {t('studio.description')}
          <textarea
            value={demo.description ?? ''}
            onChange={(e) => onPatchMeta({ description: e.target.value })}
            rows={3}
            className="w-full px-3 py-2 rounded-lg text-sm font-normal normal-case tracking-normal outline-none resize-y"
            style={FIELD_STYLE}
          />
        </label>

        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={FIELD_LABEL}>{t('studio.tags')}</span>
          <div className="flex flex-wrap items-center gap-1.5 px-2 py-1.5 rounded-lg" style={FIELD_STYLE}>
            {tags.map((tag) => (
              <span key={tag} className="inline-flex items-center gap-1 text-[11px] font-semibold pl-2 pr-1 py-0.5 rounded-full" style={{ color: 'var(--text-muted)', background: 'var(--surface-hover)', border: '1px solid var(--border)' }}>
                {tag}
                <button
                  type="button"
                  onClick={() => onPatchMeta({ tags: tags.filter((x) => x !== tag) })}
                  aria-label={t('studio.removeTag', { tag })}
                  className="grid place-items-center w-3.5 h-3.5 rounded-full hover:opacity-70"
                  style={{ color: 'var(--text-dim)' }}
                >
                  <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
                </button>
              </span>
            ))}
            <input
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={onTagKeyDown}
              onBlur={commitTag}
              placeholder={tags.length === 0 ? t('studio.tagsPlaceholder') : ''}
              className="flex-1 min-w-[140px] bg-transparent outline-none text-sm py-1"
              style={{ color: 'var(--text)' }}
            />
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={FIELD_LABEL}>{t('studio.behaviour')}</span>
          <BehaviourToggle
            label={t('studio.tour')}
            sub={t('studio.tourSub')}
            checked={!!demo.tour?.enabled}
            onChange={(v) => onPatchMeta({ tour: { enabled: v } })}
          />
          <BehaviourToggle
            label={t('studio.autoplay')}
            sub={t('studio.autoplaySub')}
            checked={demo.autoplay ?? true}
            onChange={(v) => onPatchMeta({ autoplay: v })}
          />
        </div>

        <div className="flex justify-end mt-1">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ background: 'var(--primary)', boxShadow: 'var(--sh-primary)' }}
          >
            {t('studio.done')}
          </button>
        </div>
        </>
        )}
      </div>

      <ManageThemesDialog
        demo={demo}
        open={themesOpen}
        onClose={() => setThemesOpen(false)}
        onApplyTheme={(patch) => onPatchMeta({ style: { ...demo.style, ...patch } })}
      />
    </Modal>
  )
}

function BehaviourToggle({
  label, sub, checked, onChange,
}: {
  label: string
  sub: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      role="switch"
      aria-checked={checked}
      className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left"
      style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}
    >
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold" style={{ color: 'var(--text)' }}>{label}</span>
        <span className="block text-[11.5px]" style={{ color: 'var(--text-muted)' }}>{sub}</span>
      </span>
      <span className="w-9 h-5 rounded-full relative transition-colors shrink-0" style={{ background: checked ? 'var(--primary)' : 'var(--border)' }}>
        <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style={{ left: checked ? '18px' : '2px' }} />
      </span>
    </button>
  )
}
