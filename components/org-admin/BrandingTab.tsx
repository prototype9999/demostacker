'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { Organization } from '@/lib/org-types'
import {
  listBrandProfiles, createBrandProfile, updateBrandProfile, uploadBrandLogo,
} from '@/lib/studio/brand-service'
import type { BrandProfile } from '@/lib/studio/brand-types'
import { Card, CardHead, FieldBox } from './ui'

// BRANDING tab — fully real, backed by the org-scoped `brand_profiles` table
// (RLS lets any org member read/write their own org's profiles). We operate on the
// org's earliest brand profile, creating a default one on first edit. Brand color
// and logo are persisted immediately; the live preview reflects the saved values.

const PALETTE = ['#FA7A05', '#14213D', '#2DD4BF', '#FB7185', '#7C3AED', '#0EA5E9']

const ImageIcon = (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.5-3.5L8 21" /></svg>
)
const DropletIcon = (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a10 10 0 0 0 0 20 6 6 0 0 0 0-12h-1.5a1.6 1.6 0 0 1-1.1-2.7A10 10 0 0 0 12 2Z" /></svg>
)

function orgInitials(name: string): string {
  return (name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('') || 'O').toUpperCase()
}

export default function BrandingTab({
  organization, flash,
}: { organization: Organization | null; flash: (msg: string) => void }) {
  const { t } = useTranslation()
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<BrandProfile | null>(null)
  const [color, setColor] = useState('#FA7A05')
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!supabase) return
    let cancelled = false
    ;(async () => {
      const { data: u } = await supabase!.auth.getUser()
      if (cancelled) return
      setUser(u.user)
      try {
        const list = await listBrandProfiles(supabase!, u.user!)
        if (cancelled) return
        const p = list[0] ?? null
        if (p) {
          setProfile(p)
          setColor(p.primary_color || '#FA7A05')
          setLogoUrl(p.logo_url ?? null)
        }
      } catch { /* RLS empty / offline — keep defaults */ }
    })()
    return () => { cancelled = true }
  }, [])

  // Create the org's brand profile lazily on first edit, returning its id.
  const ensureProfile = async (): Promise<BrandProfile | null> => {
    if (profile) return profile
    if (!supabase || !user || !organization) return null
    const created = await createBrandProfile(supabase, user, organization.id, {
      name: t('orgManage.brandDefaultName'),
      primary_color: color,
    })
    setProfile(created)
    return created
  }

  const pickColor = async (c: string) => {
    setColor(c)
    if (!supabase) return
    setBusy(true)
    try {
      const p = await ensureProfile()
      if (p) await updateBrandProfile(supabase, p.id, { primary_color: c })
      flash(t('orgManage.brandSaved'))
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Error')
    } finally {
      setBusy(false)
    }
  }

  const onFile = async (file: File | undefined) => {
    if (!file || !supabase || !user) return
    setBusy(true)
    try {
      const url = await uploadBrandLogo(supabase, user, file)
      const p = await ensureProfile()
      if (p) await updateBrandProfile(supabase, p.id, { logo_url: url })
      setLogoUrl(url)
      flash(t('orgManage.brandSaved'))
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Error')
    } finally {
      setBusy(false)
    }
  }

  const name = organization?.name || 'Organization'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, alignItems: 'start' }}>
        <Card>
          <CardHead icon={ImageIcon} title={t('orgManage.logoTitle')} desc={t('orgManage.logoDesc')} />
          <div style={{ padding: '4px 24px 24px' }}>
            <input ref={fileRef} type="file" accept="image/png,image/svg+xml,image/jpeg" style={{ display: 'none' }} onChange={(e) => onFile(e.target.files?.[0])} />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              style={{
                width: '100%', border: '1.5px dashed var(--border)', borderRadius: 'var(--r-md)',
                padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 9,
                textAlign: 'center', color: 'var(--text-muted)', background: 'transparent', cursor: busy ? 'wait' : 'pointer',
              }}
            >
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt="" style={{ maxHeight: 56, maxWidth: '80%', objectFit: 'contain' }} />
              ) : (
                <span style={{ color: 'var(--text-dim)', display: 'inline-flex' }}>
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4m0 0L8 8m4-4 4 4" /><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>
                </span>
              )}
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>
                {logoUrl ? t('orgManage.logoReplace') : t('orgManage.logoDrop')}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>{t('orgManage.logoHint')}</div>
            </button>
          </div>
        </Card>

        <Card>
          <CardHead icon={DropletIcon} title={t('orgManage.colorTitle')} desc={t('orgManage.colorDesc')} />
          <div style={{ padding: '4px 24px 24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {PALETTE.map((c) => {
                const on = c.toLowerCase() === color.toLowerCase()
                return (
                  <button
                    key={c}
                    type="button"
                    aria-label={c}
                    onClick={() => pickColor(c)}
                    style={{
                      width: 30, height: 30, borderRadius: 9, border: 'none', padding: 0, cursor: 'pointer',
                      background: c, boxShadow: on ? '0 0 0 2px var(--panel), 0 0 0 4px var(--text)' : 'var(--sh-sm)',
                    }}
                  />
                )
              })}
            </div>
            <FieldBox mono style={{ marginTop: 16, width: 160, justifyContent: 'flex-start', gap: 10 }}>
              <span style={{ color: 'var(--text-dim)' }}>HEX</span>
              <span>{color.toUpperCase()}</span>
            </FieldBox>
          </div>
        </Card>
      </div>

      <Card style={{ overflow: 'hidden' }}>
        <CardHead title={t('orgManage.previewTitle')} desc={t('orgManage.previewDesc')} />
        <div style={{ padding: '0 24px 24px' }}>
          <div style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid var(--border)' }}>
            <div style={{ height: 58, display: 'flex', alignItems: 'center', gap: 12, padding: '0 18px', background: color }}>
              {logoUrl
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={logoUrl} alt="" style={{ height: 30, maxWidth: 120, objectFit: 'contain' }} />
                : <span style={{ width: 30, height: 30, borderRadius: 8, background: 'rgba(255,255,255,0.25)', display: 'grid', placeItems: 'center', color: '#fff', fontWeight: 800, fontSize: 13 }}>{orgInitials(name)}</span>}
              <span style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>{name}</span>
              <span style={{ marginLeft: 'auto', color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: 600 }}>{t('orgManage.previewHub')}</span>
            </div>
            <div style={{ padding: '22px 20px', background: 'var(--panel-2)', display: 'flex', flexDirection: 'column', gap: 11 }}>
              <div style={{ height: 11, width: '42%', borderRadius: 6, background: 'var(--surface-hover)' }} />
              <div style={{ height: 9, width: '72%', borderRadius: 6, background: 'var(--surface)' }} />
              <div style={{ height: 9, width: '60%', borderRadius: 6, background: 'var(--surface)' }} />
              <div style={{ display: 'inline-flex', alignItems: 'center', height: 34, padding: '0 16px', borderRadius: 9, color: '#fff', fontSize: 13, fontWeight: 700, width: 'fit-content', marginTop: 6, background: color }}>
                {t('orgManage.previewCta')}
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  )
}
