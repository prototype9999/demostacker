'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import Modal from '@/components/ui/Modal'
import type { Demo } from '@/lib/studio/types'
import { useOrg } from '@/lib/org-context'
import { StylePicker, Swatches } from '@/components/studio/editor/PropertiesPanel'
import ManageThemesDialog from '@/components/studio/editor/ManageThemesDialog'
import { ArrowGraphic } from '@/components/studio/player/ElementOverlay'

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
  const { organization } = useOrg()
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
            {organization && (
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

/**
 * Live miniature of the published player, re-rendered straight from
 * `demo.style` on every patch: share-page surround, optional browser frame, a
 * fake screen carrying a beacon + callout card + arrow in the demo's colors,
 * and the chosen bottom navigation (buttons or progress bar). Purely
 * decorative — nothing inside is interactive.
 */
function StylePreview({ style }: { style: Demo['style'] }) {
  const { t } = useTranslation()
  const accent = style?.color ?? '#FA7A05'
  const beacon = style?.beaconStyle ?? 'pulse'
  const cardBg = style?.cardBg || '#14213D'
  const buttonBg = style?.buttonBg || accent
  const buttonText = style?.buttonText || '#fff'
  const framed = style?.frame === 'browser'
  const progress = style?.playerNav === 'progress'
  return (
    <div className="hidden md:flex flex-col gap-1.5 w-[280px] shrink-0 sticky top-0 self-start" aria-hidden data-style-preview>
      <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={FIELD_LABEL}>{t('studio.stylePreview')}</span>
      {/* Share-page surround */}
      <div className="rounded-xl p-3.5" style={{ background: style?.shareBg || 'var(--bg)', border: '1px solid var(--border)' }}>
        <div className="rounded-lg overflow-hidden" style={{ boxShadow: '0 6px 18px rgba(6,10,18,0.25)' }}>
          {/* Browser frame bar (traffic-light colors mirror BrowserFrame) */}
          {framed && (
            <div className="flex items-center gap-1 px-2" style={{ height: 14, background: '#E9EAEE' }}>
              {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => (
                <span key={c} className="rounded-full" style={{ width: 5, height: 5, background: c }} />
              ))}
            </div>
          )}
          {/* Fake app screen with a beacon, its callout card and an arrow */}
          <div className="relative" style={{ background: '#F4F5F7', height: 150 }}>
            <div className="absolute top-0 inset-x-0" style={{ height: 22, background: '#fff' }}>
              <span className="absolute rounded" style={{ left: 8, top: 7, width: 34, height: 8, background: '#DFE3E8' }} />
            </div>
            <span className="absolute rounded-md" style={{ left: 8, right: 8, top: 30, height: 18, background: '#fff' }} />
            <span className="absolute rounded-md" style={{ left: 8, right: 8, top: 54, height: 18, background: '#fff' }} />
            {/* Beacon dot in the selected style */}
            <span className="absolute grid place-items-center" style={{ left: 26, top: 92, width: 18, height: 18 }}>
              {beacon === 'pulse' && (
                <>
                  <span className="absolute inset-0 rounded-full" style={{ background: accent, animation: 'ds-preview-ping 1.8s ease-out infinite' }} />
                  <span className="rounded-full" style={{ width: 9, height: 9, background: accent, boxShadow: '0 0 0 2px rgba(255,255,255,0.9)' }} />
                </>
              )}
              {beacon === 'solid' && <span className="rounded-full" style={{ width: 11, height: 11, background: accent, boxShadow: '0 0 0 2px rgba(255,255,255,0.9)' }} />}
              {beacon === 'outline' && <span className="rounded-full" style={{ width: 11, height: 11, border: `2.5px solid ${accent}`, background: '#fff' }} />}
            </span>
            {/* Callout card */}
            <div className="absolute rounded-lg px-2.5 py-2" style={{ left: 52, top: 78, width: 120, background: cardBg, boxShadow: '0 4px 10px rgba(6,10,18,0.3)' }}>
              <div className="text-[9px] font-bold text-white leading-tight truncate">{t('studio.yourTitleHere')}</div>
              <span className="block rounded mt-1" style={{ width: '70%', height: 4, background: 'rgba(255,255,255,0.35)' }} />
              <span className="inline-block rounded px-1.5 py-0.5 mt-1.5 text-[8px] font-bold" style={{ background: buttonBg, color: buttonText }}>
                {t('studio.next')} ›
              </span>
            </div>
            {/* Arrow element in the accent color */}
            <div className="absolute" style={{ left: '72%', top: '52%', width: '20%', height: '30%' }}>
              <ArrowGraphic w={0.2} h={0.3} dir="ne" accent={accent} aspect={280 / 150} />
            </div>
          </div>
          {/* Bottom navigation in the chosen Player view */}
          <div className="flex items-center gap-1.5 px-2" style={{ height: 22, background: 'var(--panel)', borderTop: '1px solid var(--border)' }}>
            {progress ? (
              <>
                <div className="flex items-center gap-1 flex-1">
                  {[60, 0, 0, 0].map((fill, i) => (
                    <span key={i} className="flex-1 rounded-full overflow-hidden" style={{ height: 3, background: 'var(--border)' }}>
                      <span className="block h-full rounded-full" style={{ width: `${fill}%`, background: accent }} />
                    </span>
                  ))}
                </div>
                <span className="rounded grid place-items-center text-[7px] font-bold" style={{ width: 12, height: 12, background: 'var(--surface)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>‹</span>
                <span className="rounded grid place-items-center text-[7px] font-bold text-white" style={{ width: 12, height: 12, background: accent }}>›</span>
              </>
            ) : (
              <div className="flex items-center justify-center gap-1.5 flex-1">
                <span className="rounded px-1.5 py-0.5 text-[7px] font-semibold" style={{ background: 'var(--surface)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>‹ Prev</span>
                <span className="flex items-center gap-1">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className="rounded-full" style={{ width: 4, height: 4, background: i === 0 ? accent : 'var(--border)', transform: i === 0 ? 'scale(1.3)' : 'none' }} />
                  ))}
                </span>
                <span className="rounded px-1.5 py-0.5 text-[7px] font-bold text-white" style={{ background: accent }}>Next ›</span>
              </div>
            )}
          </div>
        </div>
      </div>
      <style jsx>{`
        @keyframes ds-preview-ping {
          0% { transform: scale(0.7); opacity: 0.45; }
          100% { transform: scale(2); opacity: 0; }
        }
      `}</style>
    </div>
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
