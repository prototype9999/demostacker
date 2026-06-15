'use client'

import { useEffect, useMemo, useState, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { listDemos } from '@/lib/studio/demo-service'
import { Icons } from '@/components/studio/content/icons'
import { useTheme } from '@/lib/use-theme'

function initialsFrom(name: string): string {
  const parts = name.trim().split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'U'
}

// Persist a light, local-only preference (no backend field for these yet).
function usePref(key: string, initial: boolean): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(initial)
  useEffect(() => {
    const stored = localStorage.getItem(key)
    if (stored !== null) setOn(stored === 'true')
  }, [key])
  const set = useCallback((v: boolean) => {
    setOn(v)
    localStorage.setItem(key, String(v))
  }, [key])
  return [on, set]
}

// Top-level account / preferences page. Its settings (theme, online mode) are
// app-wide, so it deliberately lives at /account, not under any one section.
export default function AccountPage() {
  const router = useRouter()
  const { t } = useTranslation()

  const [user, setUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false)
      return
    }
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) {
        router.push('/login?redirect=/account')
      } else {
        setUser(user)
        setAuthLoading(false)
      }
    })
  }, [router])

  const [demosBuilt, setDemosBuilt] = useState<number | null>(null)
  const [toastMsg, setToastMsg] = useState('')
  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(''), 2400)
  }, [])

  const [formName, setFormName] = useState('')
  const [formCompany, setFormCompany] = useState('')
  const [saving, setSaving] = useState(false)
  const [notifyEmail, setNotifyEmail] = useState(true)

  useEffect(() => {
    if (!supabase || !user) return
    supabase
      .from('profiles')
      .select('full_name, company_name, notify_by_email')
      .eq('id', user.id)
      .single()
      .then(({ data }) => {
        setFormName(data?.full_name ?? user.user_metadata?.full_name ?? '')
        setFormCompany(data?.company_name ?? '')
        setNotifyEmail(data?.notify_by_email ?? true)
      })
  }, [user])

  // Persist the email-notification preference to the profile (read server-side by
  // the notify-colleague edge function). Optimistic with a revert + toast on error.
  const toggleNotifyEmail = useCallback(async (v: boolean) => {
    if (!supabase || !user) return
    setNotifyEmail(v)
    const { error } = await supabase.from('profiles').update({ notify_by_email: v }).eq('id', user.id)
    if (error) {
      setNotifyEmail(!v)
      toast(t('account.prefSaveError'))
    }
  }, [user, toast, t])

  const saveProfile = useCallback(async () => {
    if (!supabase || !user) return
    setSaving(true)
    const name = formName.trim()
    const company = formCompany.trim()
    const [{ error: e1 }, { error: e2 }] = await Promise.all([
      supabase.from('profiles').update({ full_name: name, company_name: company }).eq('id', user.id),
      supabase.auth.updateUser({ data: { full_name: name } }),
    ])
    setSaving(false)
    if (e1 || e2) toast('Error saving profile')
    else toast(t('account.profileSaved'))
  }, [user, formName, formCompany, toast, t])

  const [autoplay, setAutoplay] = usePref('demostacker_pref_autoplay', true)
  const [captions, setCaptions] = usePref('demostacker_pref_captions', false)

  const { isLight, setLight } = useTheme()

  const email = user?.email ?? '—'
  const metaName = (user?.user_metadata?.full_name as string | undefined)?.trim()
  const name = formName || metaName || (user?.email ? user.email.split('@')[0] : 'Demo User')
  const initials = useMemo(() => initialsFrom(formName || metaName || email), [formName, metaName, email])
  const memberSince = user?.created_at
    ? new Date(user.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
    : '—'

  useEffect(() => {
    if (!supabase || !user) return
    listDemos(supabase, user).then((d) => setDemosBuilt(d.length)).catch(() => setDemosBuilt(null))
  }, [user])

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut()
    router.push('/login')
  }, [router])

  if (authLoading) {
    return (
      <div className="cs-app" style={{ minHeight: '100%', background: 'var(--bg)' }}>
        <div className="page"><p style={{ color: 'var(--text-muted)' }}>{t('common.checkingAuth')}</p></div>
      </div>
    )
  }

  return (
    <div className="cs-app" style={{ minHeight: '100%', background: 'var(--bg)' }}>
      <div className="page rise" style={{ maxWidth: 920 }}>
        <button className="back-link" onClick={() => router.back()}>
          <Icons.back size={17} /> {t('account.back')}
        </button>

        <div className="page-head" style={{ marginBottom: 24 }}>
          <div>
            <h1>{t('account.title')}</h1>
            <p>{t('account.subtitle')}</p>
          </div>
        </div>

        <div className="acct-grid">
          {/* identity */}
          <div className="card profile-card">
            <div className="avatar lg" style={{ margin: '0 auto' }}>{initials}</div>
            <div className="pc-name">{name}</div>
            <div className="pc-email mono">{email}</div>
            <div className="role-tag"><Icons.sparkle size={13} /> {t('account.role')}</div>
            <div className="pc-sep" />
            <div className="pc-stat"><span>{t('account.workspace')}</span><b>{formCompany || '—'}</b></div>
            <div className="pc-stat"><span>{t('account.memberSince')}</span><b>{memberSince}</b></div>
            <div className="pc-stat"><span>{t('account.demosBuilt')}</span><b>{demosBuilt ?? '—'}</b></div>
          </div>

          {/* details */}
          <div>
            {user && !user.email_confirmed_at && (
              <div className="card" style={{ border: '1.5px solid #f59e0b', background: 'rgba(245,158,11,0.06)', marginBottom: 0 }}>
                <div className="card-body" style={{ display: 'flex', gap: 14, alignItems: 'flex-start', padding: '16px 20px' }}>
                  <span style={{ fontSize: 20, lineHeight: 1, marginTop: 1 }}>✉</span>
                  <div>
                    <b style={{ fontSize: 14, color: '#92400e', display: 'block' }}>{t('account.verifyEmail')}</b>
                    <span style={{ fontSize: 13, color: '#78350f' }}>{t('account.verifyEmailSub')}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="card">
              <div className="card-head"><div>
                <div className="card-eyebrow">{t('account.profile')}</div>
                <div className="card-sub" style={{ marginTop: 2 }}>{t('account.profileSub')}</div>
              </div></div>
              <div className="card-body">
                <div className="form-row">
                  <div className="form-field">
                    <label>{t('account.fullName')}</label>
                    <input className="input" value={formName} onChange={e => setFormName(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label>{t('account.companyName')}</label>
                    <input className="input" value={formCompany} onChange={e => setFormCompany(e.target.value)} />
                  </div>
                </div>
                <div className="form-field">
                  <label>{t('account.email')}</label>
                  <input className="input mono" defaultValue={email} disabled />
                </div>
                <button className="btn btn-primary" onClick={saveProfile} disabled={saving} style={{ marginTop: 4 }}>
                  <Icons.check size={17} /> {saving ? '…' : t('account.saveProfile')}
                </button>
              </div>
            </div>

            <div className="card">
              <div className="card-head"><div>
                <div className="card-eyebrow">{t('account.workspace')}</div>
                <div className="card-sub" style={{ marginTop: 2 }}>{t('account.workspaceSub')}</div>
              </div></div>
              <div className="card-body">
                <div className="pref-row">
                  <span className="event-ic" style={{ width: 40, height: 40 }}><Icons.building size={20} /></span>
                  <div className="pr-txt"><b>{formCompany || '—'}</b><span>{t('account.workspacePlan')}</span></div>
                </div>
                <div className="pref-row">
                  <div className="pr-txt"><b>{t('account.teams')}</b><span>{t('account.teamsSub')}</span></div>
                  <Link href="/studio/teams" className="btn btn-ghost btn-sm" style={{ textDecoration: 'none' }}>
                    {t('account.manageTeams')}
                  </Link>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-head"><div>
                <div className="card-eyebrow">{t('account.preferences')}</div>
                <div className="card-sub" style={{ marginTop: 2 }}>{t('account.preferencesSub')}</div>
              </div></div>
              <div className="card-body" style={{ paddingTop: 4, paddingBottom: 8 }}>
                <div className="pref-row">
                  <div className="pr-txt"><b>{t('account.darkMode')}</b><span>{t('account.darkModeSub')}</span></div>
                  <button className={`toggle ${!isLight ? 'on' : ''}`} onClick={() => setLight(!isLight)}>
                    <span className="toggle-track"><span className="toggle-knob" /></span>
                    {!isLight ? t('account.on') : t('account.off')}
                  </button>
                </div>
                <div className="pref-row">
                  <div className="pr-txt"><b>{t('account.autoplay')}</b><span>{t('account.autoplaySub')}</span></div>
                  <button className={`toggle ${autoplay ? 'on' : ''}`} onClick={() => setAutoplay(!autoplay)}>
                    <span className="toggle-track"><span className="toggle-knob" /></span>
                    {autoplay ? t('account.on') : t('account.off')}
                  </button>
                </div>
                <div className="pref-row">
                  <div className="pr-txt"><b>{t('account.captions')}</b><span>{t('account.captionsSub')}</span></div>
                  <button className={`toggle ${captions ? 'on' : ''}`} onClick={() => setCaptions(!captions)}>
                    <span className="toggle-track"><span className="toggle-knob" /></span>
                    {captions ? t('account.on') : t('account.off')}
                  </button>
                </div>
                <div className="pref-row">
                  <div className="pr-txt"><b>{t('account.emailNotifications')}</b><span>{t('account.emailNotificationsSub')}</span></div>
                  <button className={`toggle ${notifyEmail ? 'on' : ''}`} onClick={() => toggleNotifyEmail(!notifyEmail)}>
                    <span className="toggle-track"><span className="toggle-knob" /></span>
                    {notifyEmail ? t('account.on') : t('account.off')}
                  </button>
                </div>
              </div>
            </div>

            <div className="card danger-card">
              <div className="card-body" style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                <div className="pr-txt" style={{ flex: 1, minWidth: 200 }}>
                  <b style={{ fontSize: 14.5, fontWeight: 700, display: 'block' }}>{t('common.signOut')}</b>
                  <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                    {t('account.signedInAs')} <span className="mono">{email}</span>
                  </span>
                </div>
                <button className="signout-btn" onClick={signOut}><Icons.signout size={17} /> {t('common.signOut')}</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={`toast ${toastMsg ? 'show' : ''}`}>
        <span className="tc"><Icons.check size={16} /></span> {toastMsg}
      </div>
    </div>
  )
}
