'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import type { BoothButton, Hub, HubContent, HubPage } from '@/lib/studio/hub-types'
import { MAX_BOOTH_BUTTONS } from '@/lib/studio/hub-types'
import { DELETABLE_SLOTS, SLOT_LABEL_KEYS } from '../hub-theme'
import { HubIcons as I } from '../hub-icons'

const MAX_BUTTON_LABEL = 40

function newButtonId(): string {
  return Math.random().toString(36).slice(2, 8)
}

const ICON_BTN: React.CSSProperties = {
  width: 26, height: 26, flexShrink: 0, display: 'grid', placeItems: 'center',
  border: '1px solid var(--border)', background: 'var(--surface)', borderRadius: 'var(--r-sm)',
  color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer',
}

const TARGET_SELECT: React.CSSProperties = {
  fontSize: 12.5, fontWeight: 700, color: 'var(--text)', padding: '6px 8px',
  borderRadius: 'var(--r-sm)', background: 'var(--surface)', border: '1px solid var(--border)',
  cursor: 'pointer', fontFamily: 'inherit', maxWidth: 150, flexShrink: 0,
}

/**
 * The booth hub's Landing panel: the landing buttons (this user's stacks, the
 * ROI Calculator, web links), a derived ROI toggle, the exclusive "Live on
 * Booth View" switch, the per-user main-menu preference and the restore list
 * for hidden landing text. Buttons ride the content draft, so undo/redo and
 * autosave apply for free; the live/menu switches are immediate actions
 * outside the draft.
 */
export default function BoothPanel({
  content,
  page,
  ownStacks,
  booth,
  user,
  onContent,
  onRestoreSlot,
}: {
  content: HubContent
  page: HubPage
  /** The owner's active stack hubs — the 'hub' button targets. */
  ownStacks: Hub[]
  /** Exclusive Booth View switch (confirmed + persisted by the page shell). */
  booth?: { enabled: boolean; busy: boolean; onToggle: () => void }
  user: User | null
  onContent: (next: HubContent, opts?: { coalesceKey?: string }) => void
  onRestoreSlot: (slot: string) => void
}) {
  const { t } = useTranslation()
  const { hasFeature, showBoothTab, refreshProfile } = useOrg()
  const canRoi = hasFeature('calculator')
  const buttons = content.buttons ?? []
  const roiOn = buttons.some((b) => b.target === 'roi')

  // Optimistic mirror of profiles.show_booth_tab (a per-user preference, not
  // part of this hub's draft).
  const [menuTab, setMenuTab] = useState(showBoothTab)
  const toggleMenuTab = async () => {
    const next = !menuTab
    setMenuTab(next)
    if (supabase && user) {
      const { error } = await supabase.from('profiles').update({ show_booth_tab: next }).eq('id', user.id)
      if (error) setMenuTab(!next)
      else refreshProfile()
    }
  }

  const setButtons = (next: BoothButton[], opts?: { coalesceKey?: string }) =>
    onContent({ ...content, buttons: next }, opts)

  const addButton = () => {
    if (buttons.length >= MAX_BOOTH_BUTTONS) return
    const firstStack = ownStacks.find((h) => !buttons.some((b) => b.hub_id === h.id))
    setButtons([
      ...buttons,
      firstStack
        ? { id: newButtonId(), label: firstStack.name.slice(0, MAX_BUTTON_LABEL), target: 'hub', hub_id: firstStack.id }
        : { id: newButtonId(), label: '', target: 'url', url: '' },
    ])
  }

  const moveUp = (idx: number) => {
    if (idx <= 0) return
    const next = [...buttons]
    ;[next[idx - 1], next[idx]] = [next[idx], next[idx - 1]]
    setButtons(next)
  }

  const removeAt = (idx: number) => setButtons(buttons.filter((_, j) => j !== idx))

  const patchAt = (idx: number, patch: Partial<BoothButton>, opts?: { coalesceKey?: string }) =>
    setButtons(buttons.map((b, j) => (j === idx ? { ...b, ...patch } : b)), opts)

  const changeTarget = (idx: number, value: string) => {
    const b = { ...buttons[idx] }
    if (value.startsWith('hub:')) {
      const hubId = value.slice(4)
      const stack = ownStacks.find((h) => h.id === hubId)
      b.target = 'hub'
      b.hub_id = hubId
      delete b.url
      if (!b.label.trim() && stack) b.label = stack.name.slice(0, MAX_BUTTON_LABEL)
    } else {
      b.target = value as BoothButton['target']
      delete b.hub_id
      if (value !== 'url') delete b.url
      if (value === 'roi' && !b.label.trim()) b.label = t('landing.calculateRoi')
    }
    setButtons(buttons.map((x, j) => (j === idx ? b : x)))
  }

  const toggleRoi = () => {
    if (roiOn) setButtons(buttons.filter((b) => b.target !== 'roi'))
    else if (buttons.length < MAX_BOOTH_BUTTONS)
      setButtons([...buttons, { id: newButtonId(), label: t('landing.calculateRoi'), target: 'roi' }])
  }

  const hiddenSlots = Array.from(DELETABLE_SLOTS).filter(
    (slot) => slot.startsWith('booth.') && page.overrides?.[slot]?.hidden,
  )

  return (
    <>
      <span className="edsec">{t('contentHub.boothEditor.buttonsLabel')}</span>
      <p className="edhint" style={{ marginTop: 0 }}>{t('contentHub.boothEditor.buttonsHint')}</p>
      {buttons.map((b, i) => (
        <div key={b.id} style={{ marginBottom: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              onClick={() => moveUp(i)}
              disabled={i === 0}
              aria-label={t('contentHub.boothEditor.moveUp')}
              style={{ ...ICON_BTN, opacity: i === 0 ? 0.4 : 1, cursor: i === 0 ? 'default' : 'pointer' }}
            >↑</button>
            <input
              value={b.label}
              maxLength={MAX_BUTTON_LABEL}
              placeholder={t('contentHub.boothEditor.buttonPlaceholder')}
              aria-label={t('contentHub.boothEditor.buttonPlaceholder')}
              className="input"
              style={{ flex: 1, minWidth: 0, fontSize: 12.5, padding: '6px 9px' }}
              onChange={(e) => patchAt(i, { label: e.target.value }, { coalesceKey: `btn-label-${b.id}` })}
            />
            <select
              value={b.target === 'hub' ? `hub:${b.hub_id}` : b.target}
              onChange={(e) => changeTarget(i, e.target.value)}
              aria-label={t('contentHub.boothEditor.targetLabel')}
              style={TARGET_SELECT}
            >
              {ownStacks.length > 0 && (
                <optgroup label={t('contentHub.boothEditor.targetStacks')}>
                  {ownStacks.map((h) => (
                    <option key={h.id} value={`hub:${h.id}`}>{h.name}</option>
                  ))}
                </optgroup>
              )}
              {b.target === 'hub' && b.hub_id && !ownStacks.some((h) => h.id === b.hub_id) && (
                <option value={`hub:${b.hub_id}`}>{t('contentHub.boothEditor.missingStack')}</option>
              )}
              {(canRoi || b.target === 'roi') && (
                <option value="roi">{t('contentHub.boothEditor.targetRoi')}</option>
              )}
              <option value="url">{t('contentHub.boothEditor.targetUrl')}</option>
            </select>
            <button onClick={() => removeAt(i)} aria-label={t('collab.remove')} style={ICON_BTN}>✕</button>
          </div>
          {b.target === 'url' && (
            <input
              value={b.url ?? ''}
              placeholder={t('contentHub.boothEditor.urlPlaceholder')}
              aria-label={t('contentHub.boothEditor.targetUrl')}
              className="input"
              style={{ width: '100%', marginTop: 4, fontSize: 12, fontFamily: 'var(--font-mono)', padding: '6px 9px' }}
              onChange={(e) => patchAt(i, { url: e.target.value }, { coalesceKey: `btn-url-${b.id}` })}
            />
          )}
        </div>
      ))}
      {buttons.length < MAX_BOOTH_BUTTONS && (
        <button className="minib" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={addButton}>
          {I.plus(14)}
          {t('contentHub.boothEditor.addButton')}
        </button>
      )}

      {(canRoi || roiOn) && (
        <>
          <div className="crow" style={{ marginTop: 14 }}>
            <span className="cn" style={{ fontWeight: 600 }}>{t('contentHub.boothEditor.roiTitle')}</span>
            <span className={`tglsm ${roiOn ? 'on' : ''}`} role="switch" aria-checked={roiOn} onClick={toggleRoi} />
          </div>
          <p className="edhint">{t('contentHub.boothEditor.roiDesc')}</p>
        </>
      )}

      <span className="edsec">{t('contentHub.boothEditor.boothViewSection')}</span>
      {booth && (
        <>
          <div className="crow">
            <span className="cn" style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {t('contentHub.boothEditor.liveTitle')}
              {booth.enabled && (
                <span className="boothbadge">
                  <span className="dot" />
                  {t('contentHub.list.onBooth')}
                </span>
              )}
            </span>
            <span
              className={`tglsm ${booth.enabled ? 'on' : ''}`}
              role="switch"
              aria-checked={booth.enabled}
              aria-disabled={booth.busy || undefined}
              style={booth.busy ? { opacity: 0.55, cursor: 'default' } : undefined}
              onClick={booth.busy ? undefined : booth.onToggle}
            />
          </div>
          <p className="edhint">{t('contentHub.boothEditor.liveDesc')}</p>
        </>
      )}
      <div className="crow">
        <span className="cn" style={{ fontWeight: 600 }}>{t('contentHub.boothEditor.menuTitle')}</span>
        <span className={`tglsm ${menuTab ? 'on' : ''}`} role="switch" aria-checked={menuTab} onClick={toggleMenuTab} />
      </div>
      <p className="edhint">{t('contentHub.boothEditor.menuDesc')}</p>

      {hiddenSlots.length > 0 && (
        <>
          <span className="edsec">{t('contentHub.editor.hiddenElements')}</span>
          {hiddenSlots.map((slot) => (
            <div className="crow" key={slot}>
              <span className="cn">{t(`contentHub.editor.${SLOT_LABEL_KEYS[slot]}`)}</span>
              <button
                className="minib"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                onClick={() => onRestoreSlot(slot)}
                title={t('contentHub.editor.restore')}
              >
                {I.eye(14)}
                {t('contentHub.editor.restore')}
              </button>
            </div>
          ))}
        </>
      )}
    </>
  )
}
