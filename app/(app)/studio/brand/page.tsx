'use client'

import { useCallback, useEffect, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import { useOrg } from '@/lib/org-context'
import {
  listBrandProfiles,
  createBrandProfile,
  updateBrandProfile,
  deleteBrandProfile,
  uploadBrandLogo,
} from '@/lib/studio/brand-service'
import type { BrandProfile } from '@/lib/studio/brand-types'
import CollabShareModal, { type CollabTarget } from '@/components/collab/CollabShareModal'

export default function BrandPage() {
  const { t } = useTranslation()
  const router = useRouter()
  const { user, online } = useStudioAuth()
  const { organization, canCreate, loading: orgLoading } = useOrg()

  // Brand management is a creator/admin capability; redirect viewers away.
  useEffect(() => {
    if (!orgLoading && !canCreate) router.replace('/studio/content')
  }, [orgLoading, canCreate, router])

  const [profiles, setProfiles] = useState<BrandProfile[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState<BrandProfile | null>(null)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [uploading, setUploading] = useState(false)
  const [collabTarget, setCollabTarget] = useState<CollabTarget | null>(null)

  const selected = profiles.find((p) => p.id === selectedId) ?? null
  // Profiles you own (editable) vs. org-mates' profiles shared with you (read-only).
  const mine = profiles.filter((p) => p.created_by === user?.id)
  const sharedByTeam = profiles.filter((p) => p.created_by !== user?.id && p.shared)

  const refresh = useCallback(() => {
    if (!supabase || !user) {
      setLoading(false)
      return
    }
    listBrandProfiles(supabase, user)
      .then((rows) => {
        setProfiles(rows)
        const mineRows = rows.filter((r) => r.created_by === user.id)
        // A ?brand= deep-link (e.g. from global search) selects that profile if owned.
        const urlBrand = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('brand') : null
        const deepLinked = urlBrand && mineRows.some((r) => r.id === urlBrand) ? urlBrand : null
        setSelectedId((cur) => cur ?? deepLinked ?? mineRows[0]?.id ?? null)
      })
      .catch(() => setProfiles([]))
      .finally(() => setLoading(false))
  }, [user])

  useEffect(refresh, [refresh])
  useEffect(() => { setDraft(selected ? { ...selected } : null) }, [selectedId, selected?.updated_at]) // eslint-disable-line react-hooks/exhaustive-deps

  const addProfile = async () => {
    if (!supabase || !user || !organization) return
    const created = await createBrandProfile(supabase, user, organization.id, { name: t('brand.untitled') })
    setProfiles((p) => [...p, created])
    setSelectedId(created.id)
  }

  const save = async () => {
    if (!supabase || !draft) return
    setSaveState('saving')
    const { id, organization_id, created_by, created_at, updated_at, ...patch } = draft
    void organization_id; void created_by; void created_at; void updated_at
    await updateBrandProfile(supabase, id, patch)
    setProfiles((p) => p.map((x) => (x.id === id ? { ...draft } : x)))
    setSaveState('saved')
    setTimeout(() => setSaveState('idle'), 1500)
  }

  const remove = async (id: string) => {
    if (!supabase) return
    if (!confirm(t('brand.confirmDelete'))) return
    await deleteBrandProfile(supabase, id)
    setProfiles((p) => {
      const next = p.filter((x) => x.id !== id)
      setSelectedId(next.filter((x) => x.created_by === user?.id)[0]?.id ?? null)
      return next
    })
  }

  const onLogo = async (file: File) => {
    if (!supabase || !user || !draft) return
    setUploading(true)
    try {
      const url = await uploadBrandLogo(supabase, user, file)
      setDraft({ ...draft, logo_url: url })
    } finally {
      setUploading(false)
    }
  }

  const field = (k: keyof BrandProfile, value: string) => draft && setDraft({ ...draft, [k]: value })

  return (
    <div className="cs-app p-6 max-w-5xl mx-auto" style={{ color: 'var(--text)' }}>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">{t('brand.title')}</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>{t('brand.subtitle')}</p>
        </div>
        {online && organization && (
          <button onClick={addProfile} className="px-4 py-2 rounded-lg text-sm font-semibold text-white" style={{ background: '#FA7A05' }}>
            {t('brand.newProfile')}
          </button>
        )}
      </div>

      {!online ? (
        <Notice>{t('studio.offlineNotice')}</Notice>
      ) : !organization ? (
        <Notice>{t('brand.noOrg')}</Notice>
      ) : loading ? (
        <p style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</p>
      ) : mine.length === 0 && sharedByTeam.length === 0 ? (
        <Notice>{t('brand.empty')}</Notice>
      ) : (
       <>
        {mine.length === 0 ? (
          <Notice>{t('brand.empty')}</Notice>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6">
          {/* Profile list (mine only — editable) */}
          <div className="flex md:flex-col gap-2">
            {mine.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelectedId(p.id)}
                className="text-left px-3 py-2 rounded-lg text-sm font-medium truncate flex items-center gap-2"
                style={{
                  background: p.id === selectedId ? 'var(--primary-soft)' : 'transparent',
                  border: `1px solid ${p.id === selectedId ? 'var(--primary-border)' : 'var(--border)'}`,
                }}
              >
                <span className="truncate flex-1">{p.name}</span>
                {p.shared && <span title={t('brand.sharedBadge')} style={{ fontSize: 10, fontWeight: 700, color: 'var(--teal)' }}>●</span>}
              </button>
            ))}
          </div>

          {/* Editor */}
          {draft && (
            <div className="rounded-xl p-5" style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}>
              {/* Live header preview */}
              <div className="rounded-lg overflow-hidden mb-5" style={{ border: '1px solid var(--border)' }}>
                <div className="flex items-center gap-3 px-4 h-12" style={{ background: draft.header_color || '#14213D' }}>
                  {draft.logo_url
                    ? <Image src={draft.logo_url} alt="" width={28} height={28} style={{ borderRadius: 6, objectFit: 'contain' }} />
                    : <div className="w-7 h-7 rounded-md" style={{ background: draft.primary_color || '#FA7A05' }} />}
                  <span className="text-white font-semibold text-sm truncate">{draft.welcome_headline || draft.name}</span>
                </div>
                <div className="p-4 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {draft.welcome_body || t('brand.previewBody')}
                  <div className="mt-3">
                    <span className="inline-block px-3 py-1.5 rounded-md text-xs font-semibold text-white" style={{ background: draft.primary_color || '#FA7A05' }}>
                      {draft.cta_label || t('share.continue')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Text label={t('brand.name')} value={draft.name} onChange={(v) => field('name', v)} />
                <div>
                  <Label>{t('brand.logo')}</Label>
                  <label className="flex items-center gap-2 px-3 py-2 rounded-md text-sm cursor-pointer" style={{ background: 'var(--input-bg)', border: '1px solid var(--border)' }}>
                    {uploading ? t('brand.uploading') : t('brand.uploadLogo')}
                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) onLogo(f); e.target.value = '' }} />
                  </label>
                </div>
                <Color label={t('brand.primaryColor')} value={draft.primary_color} onChange={(v) => field('primary_color', v)} />
                <Color label={t('brand.headerColor')} value={draft.header_color} onChange={(v) => field('header_color', v)} />
                <Text label={t('brand.welcomeHeadline')} value={draft.welcome_headline ?? ''} onChange={(v) => field('welcome_headline', v)} />
                <Text label={t('brand.ctaLabel')} value={draft.cta_label ?? ''} onChange={(v) => field('cta_label', v)} />
                <Text label={t('brand.ctaUrl')} value={draft.cta_url ?? ''} onChange={(v) => field('cta_url', v)} placeholder="https://…" />
                <Text label={t('brand.bookingUrl')} value={draft.booking_url ?? ''} onChange={(v) => field('booking_url', v)} placeholder="https://…" />
                <div className="sm:col-span-2">
                  <Label>{t('brand.welcomeBody')}</Label>
                  <textarea
                    value={draft.welcome_body ?? ''}
                    onChange={(e) => field('welcome_body', e.target.value)}
                    rows={2}
                    className="w-full px-3 py-2 rounded-md text-sm outline-none resize-none"
                    style={{ background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
                  />
                </div>
              </div>

              {/* Share with organization */}
              <label className="flex items-start gap-3 mt-5 pt-4 cursor-pointer" style={{ borderTop: '1px solid var(--border)' }}>
                <input
                  type="checkbox"
                  checked={draft.shared}
                  onChange={(e) => setDraft({ ...draft, shared: e.target.checked })}
                  style={{ width: 16, height: 16, marginTop: 2, accentColor: '#FA7A05' }}
                />
                <span>
                  <span className="block text-sm font-semibold">{t('brand.shareWithOrg')}</span>
                  <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>{t('brand.shareWithOrgHint')}</span>
                </span>
              </label>

              <div className="flex items-center gap-3 mt-4 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
                <button onClick={save} className="px-4 py-2 rounded-lg text-sm font-semibold text-white" style={{ background: '#FA7A05' }}>
                  {saveState === 'saving' ? t('brand.saving') : saveState === 'saved' ? t('brand.saved') : t('brand.save')}
                </button>
                <button
                  onClick={() => setCollabTarget({ kind: 'brand', brandProfileId: draft.id, title: draft.name })}
                  className="px-3 py-2 rounded-md text-sm font-medium"
                  style={{ background: 'var(--bg)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
                >
                  {t('collab.shareWithTeam')}
                </button>
                <button onClick={() => remove(draft.id)} className="ml-auto px-3 py-2 rounded-md text-sm" style={{ color: '#dc2626' }}>
                  {t('brand.delete')}
                </button>
              </div>
            </div>
          )}
        </div>
        )}

        {/* Shared by your team — read-only previews of org-mates' shared brands */}
        {sharedByTeam.length > 0 && (
          <section className="mt-8">
            <h2 className="text-base font-bold mb-1">{t('brand.sharedByTeam')}</h2>
            <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>{t('brand.sharedByTeamHint')}</p>
            <div className="flex gap-4 overflow-x-auto pb-2">
              {sharedByTeam.map((p) => (
                <div key={p.id} className="rounded-xl overflow-hidden shrink-0" style={{ width: 240, border: '1px solid var(--border)', background: 'var(--surface)' }}>
                  <div className="flex items-center gap-2 px-3 h-10" style={{ background: p.header_color || '#14213D' }}>
                    {p.logo_url
                      ? <Image src={p.logo_url} alt="" width={20} height={20} style={{ borderRadius: 4, objectFit: 'contain' }} />
                      : <div className="w-5 h-5 rounded" style={{ background: p.primary_color || '#FA7A05' }} />}
                    <span className="text-white text-xs font-semibold truncate">{p.welcome_headline || p.name}</span>
                  </div>
                  <div className="p-3">
                    <div className="text-sm font-semibold truncate">{p.name}</div>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="w-4 h-4 rounded" style={{ background: p.primary_color }} title={p.primary_color} />
                      <span className="w-4 h-4 rounded" style={{ background: p.header_color }} title={p.header_color} />
                      <span className="ml-auto text-[10px] font-bold uppercase" style={{ color: 'var(--teal)' }}>{t('brand.sharedBadge')}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
       </>
      )}

      {collabTarget && user && (
        <CollabShareModal target={collabTarget} user={user} onClose={() => setCollabTarget(null)} />
      )}
    </div>
  )
}

function Label({ children }: { children: React.ReactNode }) {
  return <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>{children}</label>
}
function Text({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div>
      <Label>{label}</Label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 rounded-md text-sm outline-none"
        style={{ background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
      />
    </div>
  )
}
function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="w-9 h-9 rounded-md cursor-pointer" style={{ border: '1px solid var(--border)', background: 'transparent' }} />
        <input value={value} onChange={(e) => onChange(e.target.value)} className="flex-1 px-3 py-2 rounded-md text-sm outline-none" style={{ background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' }} />
      </div>
    </div>
  )
}
function Notice({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl p-10 text-center text-sm" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>{children}</div>
}
