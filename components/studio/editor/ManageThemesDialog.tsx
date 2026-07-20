'use client'

import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import type { Demo, DemoStyle } from '@/lib/studio/types'
import {
  createTheme,
  deleteTheme,
  listThemes,
  setDefaultTheme,
  themeToStylePatch,
  updateTheme,
  type DemoTheme,
  type DemoThemeColors,
} from '@/lib/studio/theme-service'
import Modal from '@/components/ui/Modal'
import { COLORS, StylePicker, Swatches } from './PropertiesPanel'
import StylePreview from './StylePreview'

// Card/button palettes lean darker/lighter than the accent set.
const CARD_COLORS = ['#14213D', '#0B1220', '#1E1B4B', '#FA7A05', '#0d9488', '#7c3aed']
const BUTTON_TEXT_COLORS = ['#FFFFFF', '#14213D', '#0B1220', '#FA7A05']

/**
 * Personal theme manager (Demo settings → Style → Demo themes → Configure):
 * list, create, rename, delete and set-default the signed-in user's themes,
 * and apply one to the open demo. Applying SNAPSHOTS the colors into
 * demo.style via the parent's onPatchMeta, so it rides the editor's
 * dirty→Save flow. The preview column mirrors the Style tab's: it shows the
 * demo as it would look with the draft (while creating) or the selected
 * theme applied.
 */
export default function ManageThemesDialog({
  demo,
  open,
  onClose,
  onApplyTheme,
}: {
  demo: Demo
  open: boolean
  onClose: () => void
  onApplyTheme: (patch: Partial<DemoStyle>) => void
}) {
  const { t } = useTranslation()
  const { user } = useStudioAuth()
  const [themes, setThemes] = useState<DemoTheme[] | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftColors, setDraftColors] = useState<DemoThemeColors>({ color: '#FA7A05', cardBg: '#14213D', buttonBg: '#FA7A05', buttonText: '#FFFFFF', beaconStyle: 'pulse' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!supabase || !user) {
      setThemes([])
      return
    }
    try {
      const all = await listThemes(supabase, user.id)
      setThemes(all)
      setSelectedId((cur) => cur ?? demo.style?.themeId ?? all.find((x) => x.is_default)?.id ?? null)
    } catch {
      setThemes([])
      setError(t('studio.themeLoadError'))
    }
  }, [user, demo.style?.themeId, t])

  useEffect(() => {
    if (open) {
      setThemes(null)
      setMenuFor(null)
      setCreateOpen(false)
      setError(null)
      refresh()
    }
  }, [open, refresh])

  if (!open) return null
  const selected = themes?.find((x) => x.id === selectedId) ?? null

  // What the demo would look like after saving: draft colors while the create
  // form is open, otherwise the selected theme, over the demo's current style.
  const previewStyle: Demo['style'] = createOpen
    ? { ...demo.style, ...draftColors }
    : selected
      ? { ...demo.style, ...themeToStylePatch(selected) }
      : demo.style

  const chip = (color: string | undefined, label: string) => (
    <span className="inline-flex items-center gap-1 mr-2">
      <span className="text-[10.5px]" style={{ color: 'var(--text-dim)' }}>{label}</span>
      <span className="w-3.5 h-3.5 rounded-full inline-block" style={{ background: color ?? 'var(--surface)', border: '1px solid var(--border)' }} title={color} />
    </span>
  )
  const badge = (label: string, primary?: boolean) => (
    <span
      className="text-[9.5px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full"
      style={
        primary
          ? { background: 'var(--primary-soft)', color: 'var(--primary-ink)', border: '1px solid var(--primary-border)' }
          : { background: 'var(--surface)', color: 'var(--text-dim)', border: '1px solid var(--border)' }
      }
    >
      {label}
    </span>
  )

  return (
    <Modal open onClose={onClose} title={t('studio.manageThemes')} subtitle={t('studio.manageThemesSub')} maxWidth={860}>
      {!user ? (
        <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>{t('studio.themeSignedOut')}</p>
      ) : themes === null ? (
        <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</p>
      ) : (
        <div className="flex gap-5 items-start">
        <div className="flex flex-col gap-2 flex-1 min-w-0">
          {error && <p className="text-[12px] font-medium" style={{ color: '#dc2626' }}>{error}</p>}
          <button
            onClick={() => setCreateOpen((v) => !v)}
            className="w-full px-3 py-2.5 rounded-xl text-sm font-semibold text-center"
            style={{ border: '1px dashed var(--border)', color: 'var(--primary-ink)', background: 'var(--bg)' }}
          >
            + {t('studio.themeCreate')}
          </button>

          {createOpen && (
            <div className="rounded-xl p-3 flex flex-col gap-3" style={{ border: '1px solid var(--border)', background: 'var(--panel)' }}>
              <input
                className="w-full px-2.5 py-2 rounded-md text-[13px]"
                style={{ background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
                value={draftName}
                placeholder={t('studio.themeName')}
                onChange={(e) => setDraftName(e.target.value)}
              />
              <ColorRow label={t('studio.themeColorHotspot')}>
                <Swatches value={draftColors.color ?? '#FA7A05'} onChange={(color) => setDraftColors((c) => ({ ...c, color }))} />
              </ColorRow>
              <ColorRow label={t('studio.themeColorCard')}>
                <Swatches colors={CARD_COLORS} value={draftColors.cardBg ?? '#14213D'} onChange={(cardBg) => setDraftColors((c) => ({ ...c, cardBg }))} />
              </ColorRow>
              <ColorRow label={t('studio.themeColorButton')}>
                <Swatches colors={COLORS} value={draftColors.buttonBg ?? '#FA7A05'} onChange={(buttonBg) => setDraftColors((c) => ({ ...c, buttonBg }))} />
              </ColorRow>
              <ColorRow label={t('studio.themeColorButtonText')}>
                <Swatches colors={BUTTON_TEXT_COLORS} value={draftColors.buttonText ?? '#FFFFFF'} onChange={(buttonText) => setDraftColors((c) => ({ ...c, buttonText }))} />
              </ColorRow>
              <StylePicker value={draftColors.beaconStyle ?? 'pulse'} accent={draftColors.color ?? '#FA7A05'} onChange={(beaconStyle) => setDraftColors((c) => ({ ...c, beaconStyle }))} />
              <button
                disabled={busy || !supabase}
                onClick={async () => {
                  if (!supabase || !user) return
                  setBusy(true)
                  setError(null)
                  try {
                    const theme = await createTheme(supabase, user.id, draftName.trim() || t('studio.themeName'), draftColors)
                    setCreateOpen(false)
                    setDraftName('')
                    setSelectedId(theme.id)
                    await refresh()
                  } catch {
                    setError(t('studio.themeSaveError'))
                  } finally {
                    setBusy(false)
                  }
                }}
                className="self-end px-3.5 py-1.5 rounded-md text-[12.5px] font-semibold text-white disabled:opacity-50"
                style={{ background: 'var(--primary)' }}
              >
                {t('studio.themeCreate')}
              </button>
            </div>
          )}

          {themes.length === 0 && !createOpen && (
            <div className="rounded-xl p-6 text-center" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
              <p style={{ fontSize: 13 }}>{t('studio.themeEmpty')}</p>
            </div>
          )}

          {themes.map((theme) => (
            <div
              key={theme.id}
              className="relative rounded-xl p-3 flex flex-col gap-1.5"
              style={{
                border: `1px solid ${selectedId === theme.id ? 'var(--primary-border)' : 'var(--border)'}`,
                background: selectedId === theme.id ? 'var(--primary-soft)' : 'var(--panel)',
              }}
            >
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedId(theme.id)}
                  aria-label={theme.name}
                  className="w-4 h-4 rounded-full shrink-0 grid place-items-center"
                  style={{ border: `2px solid ${selectedId === theme.id ? 'var(--primary)' : 'var(--border)'}` }}
                >
                  {selectedId === theme.id && <span className="w-2 h-2 rounded-full" style={{ background: 'var(--primary)' }} />}
                </button>
                {renamingId === theme.id ? (
                  <input
                    autoFocus
                    defaultValue={theme.name}
                    className="flex-1 px-2 py-1 rounded-md text-[13px] font-bold"
                    style={{ background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter' && supabase) {
                        const name = (e.target as HTMLInputElement).value.trim() || theme.name
                        setRenamingId(null)
                        try {
                          await updateTheme(supabase, theme.id, { name })
                        } catch {
                          setError(t('studio.themeSaveError'))
                        }
                        refresh()
                      }
                      if (e.key === 'Escape') setRenamingId(null)
                    }}
                    onBlur={async (e) => {
                      if (supabase) {
                        try {
                          await updateTheme(supabase, theme.id, { name: e.target.value.trim() || theme.name })
                        } catch {
                          setError(t('studio.themeSaveError'))
                        }
                      }
                      setRenamingId(null)
                      refresh()
                    }}
                  />
                ) : (
                  <span className="text-[13.5px] font-bold" style={{ color: 'var(--text)' }}>{theme.name}</span>
                )}
                {demo.style?.themeId === theme.id && badge(t('studio.themeCurrent'), true)}
                {theme.is_default && badge(t('studio.themeDefaultBadge'))}
                <div className="flex-1" />
                <button
                  onClick={() => setMenuFor(menuFor === theme.id ? null : theme.id)}
                  className="w-7 h-7 grid place-items-center rounded-md"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label="⋮"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="12" cy="19" r="1.7" /></svg>
                </button>
              </div>
              <div className="flex items-center pl-6">
                {chip(theme.colors?.cardBg, t('studio.themeColorCard'))}
                {chip(theme.colors?.color, t('studio.themeColorHotspot'))}
                {chip(theme.colors?.buttonBg, t('studio.themeColorButton'))}
              </div>
              {menuFor === theme.id && (
                <>
                  <div className="fixed inset-0" style={{ zIndex: 50 }} onClick={() => setMenuFor(null)} />
                  <div
                    className="absolute right-2 top-10 w-52 p-1 rounded-lg flex flex-col"
                    style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-md)', zIndex: 60 }}
                  >
                    <MenuBtn label={t('studio.themeRename')} onClick={() => { setRenamingId(theme.id); setMenuFor(null) }} />
                    <MenuBtn
                      label={t('studio.themeSetDefault')}
                      onClick={async () => {
                        setMenuFor(null)
                        if (supabase && user) {
                          try {
                            await setDefaultTheme(supabase, user.id, theme.id)
                          } catch {
                            setError(t('studio.themeSaveError'))
                          }
                          refresh()
                        }
                      }}
                    />
                    <MenuBtn
                      danger
                      label={t('studio.themeDelete')}
                      onClick={async () => {
                        setMenuFor(null)
                        if (supabase && window.confirm(`${t('studio.themeDelete')}: ${theme.name}?`)) {
                          try {
                            await deleteTheme(supabase, theme.id)
                            if (selectedId === theme.id) setSelectedId(null)
                          } catch {
                            setError(t('studio.themeSaveError'))
                          }
                          refresh()
                        }
                      }}
                    />
                  </div>
                </>
              )}
            </div>
          ))}

          <div className="flex items-center justify-end gap-2 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
            <button onClick={onClose} className="px-3.5 py-2 rounded-md text-[13px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              {t('studio.cancel')}
            </button>
            <button
              disabled={!selected}
              onClick={() => {
                if (selected) {
                  onApplyTheme(themeToStylePatch(selected))
                  onClose()
                }
              }}
              className="px-4 py-2 rounded-md text-[13px] font-semibold text-white disabled:opacity-50"
              style={{ background: 'var(--primary)' }}
            >
              {t('studio.themeApply')}
            </button>
          </div>
        </div>
        <StylePreview style={previewStyle} />
        </div>
      )}
    </Modal>
  )
}

function ColorRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>{label}</span>
      {children}
    </div>
  )
}

function MenuBtn({ label, onClick, danger }: { label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      className="px-2.5 py-2 rounded-md text-[12.5px] font-medium text-left"
      style={{ color: danger ? '#dc2626' : 'var(--text)' }}
    >
      {label}
    </button>
  )
}
