'use client'

import { Suspense, useEffect, useMemo, useRef, useState, useCallback } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { listDemos } from '@/lib/studio/demo-service'
import { uploadAvatar } from '@/lib/studio/storage'
import { Icons } from '@/components/studio/content/icons'
import { useTheme } from '@/lib/use-theme'
import { useOrg } from '@/lib/org-context'
import Modal from '@/components/ui/Modal'
import SegmentedNav from '@/components/ui/SegmentedNav'
import Select from '@/components/ui/Select'
import UserAvatar from '@/components/account/UserAvatar'
import AvatarArt from '@/components/account/AvatarArt'
import { AVATARS, DEFAULT_AVATAR, parseAvatar, type AvatarDescriptor } from '@/lib/avatars'

const TABS = ['profile', 'security', 'workspace', 'preferences', 'meet'] as const
type Tab = (typeof TABS)[number]

// Language options mirror components/LanguageSelector.tsx — each language is
// shown in its own language, so the labels are deliberately not translated.
const LANGS = [
  { value: 'en', label: '🇺🇸 EN' },
  { value: 'ja', label: '🇯🇵 日本語' },
  { value: 'ko', label: '🇰🇷 한국어' },
  { value: 'es', label: '🇪🇸 ES' },
  { value: 'fr', label: '🇫🇷 FR' },
  { value: 'it', label: '🇮🇹 IT' },
]

function initialsFrom(name: string): string {
  const parts = name.trim().split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'U'
}

// Only http(s) URLs may reach the preview iframe / open-link anchor.
function safeCalendarUrl(raw: string): string | null {
  const s = raw.trim()
  if (!s) return null
  try {
    const u = new URL(s)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null
  } catch {
    return null
  }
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
function AccountPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { t, i18n } = useTranslation()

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

  const [tab, setTab] = useState<Tab>('profile')

  // Deep links like /account?tab=security open on the named tab (mirrors the
  // org-admin page's ?tab= handling).
  useEffect(() => {
    const q = searchParams.get('tab')
    if (q && (TABS as readonly string[]).includes(q)) setTab(q as Tab)
  }, [searchParams])

  const [demosBuilt, setDemosBuilt] = useState<number | null>(null)
  const [toastMsg, setToastMsg] = useState('')
  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(''), 2400)
  }, [])

  const { role, isSuperadmin, canManageOrg, refreshProfile } = useOrg()

  // The user's real DemoStacker role (Viewer / Creator / Admin), shown read-only.
  // Superadmins present as Admin; the null/loading fallback is the least-privileged Viewer.
  const roleLabelKey =
    role === 'admin' || isSuperadmin ? 'orgManage.roleAdmin'
    : role === 'creator' ? 'orgManage.roleCreator'
    : 'orgManage.roleViewer'

  const [formName, setFormName] = useState('')
  const [formTitle, setFormTitle] = useState('')
  const [formCompany, setFormCompany] = useState('')
  const [saving, setSaving] = useState(false)
  const [notifyEmail, setNotifyEmail] = useState(true)

  // Avatar: { type:'initials' } | { type:'art', id } | { type:'photo', url }.
  const [avatar, setAvatar] = useState<AvatarDescriptor | null>(null)
  const [photoOpen, setPhotoOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  // The avatar as it was when the photo modal opened, so Cancel can revert.
  const avatarBeforeEdit = useRef<AvatarDescriptor | null>(null)

  // Password change (Security tab).
  const [pw, setPw] = useState({ cur: '', next: '', conf: '' })
  const [showPw, setShowPw] = useState(false)
  const [pwSaving, setPwSaving] = useState(false)

  // Booking link (Meet me tab).
  const [calLink, setCalLink] = useState('')
  const [calSaving, setCalSaving] = useState(false)
  const [calPreview, setCalPreview] = useState(false)
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!supabase || !user) return
    supabase
      .from('profiles')
      .select('full_name, title, company_name, notify_by_email, avatar, calendar_link')
      .eq('id', user.id)
      .single()
      .then(({ data }) => {
        setFormName(data?.full_name ?? user.user_metadata?.full_name ?? '')
        setFormTitle(data?.title ?? '')
        setFormCompany(data?.company_name ?? '')
        setNotifyEmail(data?.notify_by_email ?? true)
        setAvatar(parseAvatar(data?.avatar) ?? DEFAULT_AVATAR)
        setCalLink(data?.calendar_link ?? '')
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
    const title = formTitle.trim()
    const company = formCompany.trim()
    const [{ error: e1 }, { error: e2 }] = await Promise.all([
      supabase.from('profiles').update({ full_name: name, title, company_name: company, avatar }).eq('id', user.id),
      supabase.auth.updateUser({ data: { full_name: name } }),
    ])
    setSaving(false)
    if (e1 || e2) toast('Error saving profile')
    else {
      toast(t('account.profileSaved'))
      refreshProfile() // refresh the app-wide Banner name/avatar
    }
  }, [user, formName, formTitle, formCompany, avatar, toast, t, refreshProfile])

  // ----- Password (Security tab) -----
  const savePassword = useCallback(async () => {
    if (!pw.cur || !pw.next) return toast(t('account.passwordEnterBoth'))
    if (pw.next !== pw.conf) return toast(t('account.passwordMismatch'))
    if (pw.next.length < 8) return toast(t('account.passwordTooShort'))
    if (!supabase || !user?.email) return
    setPwSaving(true)
    // Re-authenticate with the current password before allowing the change.
    const { error: signErr } = await supabase.auth.signInWithPassword({ email: user.email, password: pw.cur })
    if (signErr) {
      setPwSaving(false)
      return toast(t('account.currentPasswordWrong'))
    }
    const { error } = await supabase.auth.updateUser({ password: pw.next })
    setPwSaving(false)
    if (error) return toast(error.message)
    setPw({ cur: '', next: '', conf: '' })
    toast(t('account.passwordUpdated'))
  }, [pw, user, toast, t])

  // ----- Booking link (Meet me tab) -----
  // Saves only calendar_link, so it can't clobber unsaved Profile-tab edits.
  const saveCalendarLink = useCallback(async () => {
    const trimmed = calLink.trim()
    if (trimmed && !safeCalendarUrl(trimmed)) return toast(t('account.meetLinkInvalid'))
    if (!supabase || !user) return
    setCalSaving(true)
    const { error } = await supabase.from('profiles').update({ calendar_link: trimmed || null }).eq('id', user.id)
    setCalSaving(false)
    toast(error ? 'Error saving link' : t('account.meetLinkSaved'))
  }, [calLink, user, toast, t])

  const copyCalLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(calLink.trim())
    } catch {
      return // clipboard needs a secure context; fail silently like elsewhere
    }
    setCopied(true)
    if (copyTimer.current) clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => setCopied(false), 1400)
  }, [calLink])

  // ----- Avatar / photo modal -----
  const openPhoto = useCallback(() => {
    avatarBeforeEdit.current = avatar
    setPhotoOpen(true)
  }, [avatar])

  const cancelPhoto = useCallback(() => {
    setAvatar(avatarBeforeEdit.current)
    setPhotoOpen(false)
  }, [])

  const donePhoto = useCallback(async () => {
    setPhotoOpen(false)
    if (supabase && user) {
      await supabase.from('profiles').update({ avatar }).eq('id', user.id)
      refreshProfile()
    }
    toast(t('account.photoUpdated'))
  }, [avatar, user, toast, t, refreshProfile])

  const onPickFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = '' // allow re-picking the same file
    if (!f) return
    if (!supabase || !user) {
      // No backend configured — preview locally via a data URL.
      const reader = new FileReader()
      reader.onload = () => { setAvatar({ type: 'photo', url: String(reader.result) }); toast(t('account.photoUploaded')) }
      reader.readAsDataURL(f)
      return
    }
    try {
      const url = await uploadAvatar(supabase, user, f)
      setAvatar({ type: 'photo', url })
      toast(t('account.photoUploaded'))
    } catch {
      toast('Error uploading photo')
    }
  }, [user, toast, t])

  const [autoplay, setAutoplay] = usePref('demostacker_pref_autoplay', true)
  const [captions, setCaptions] = usePref('demostacker_pref_captions', false)

  const { isLight, setLight } = useTheme()

  // Interface language — same mechanism as the banner's LanguageSelector.
  // Read in an effect (not the initializer) to avoid an SSG hydration mismatch.
  const [lang, setLang] = useState('en')
  useEffect(() => { setLang(localStorage.getItem('demostacker_language') ?? 'en') }, [])
  const changeLang = useCallback((code: string) => {
    i18n.changeLanguage(code)
    localStorage.setItem('demostacker_language', code)
    document.documentElement.lang = code
    setLang(code)
  }, [i18n])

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

  const calUrl = safeCalendarUrl(calLink)

  const tabItems = [
    { key: 'profile', label: t('account.profile'), onSelect: () => setTab('profile') },
    { key: 'security', label: t('account.security'), onSelect: () => setTab('security') },
    { key: 'workspace', label: t('account.workspace'), onSelect: () => setTab('workspace') },
    { key: 'preferences', label: t('account.preferences'), onSelect: () => setTab('preferences') },
    { key: 'meet', label: t('account.tabMeet'), onSelect: () => setTab('meet') },
  ]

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
            <div className="pc-avatar-wrap">
              <div className="pc-avatar"><UserAvatar avatar={avatar} initials={initials} size={120} /></div>
              <button className="pc-cam" onClick={openPhoto} title={t('account.changePhotoTitle')}>
                <Icons.camera size={15} />
              </button>
            </div>
            <div className="pc-name">{name}</div>
            {formTitle && <div className="pc-role-line">{formTitle}</div>}
            <div className="role-tag"><Icons.sparkle size={13} /> {t(roleLabelKey)}</div>
            <div className="pc-sep" />
            <div className="pc-stat"><span>{t('account.workspace')}</span><b>{formCompany || '—'}</b></div>
            <div className="pc-stat"><span>{t('account.memberSince')}</span><b>{memberSince}</b></div>
            <div className="pc-stat"><span>{t('account.demosBuilt')}</span><b>{demosBuilt ?? '—'}</b></div>
          </div>

          {/* details */}
          <div>
            {user && !user.email_confirmed_at && (
              <div className="card" style={{ border: '1.5px solid #f59e0b', background: 'rgba(245,158,11,0.06)', marginBottom: 18 }}>
                <div className="card-body" style={{ display: 'flex', gap: 14, alignItems: 'flex-start', padding: '16px 20px' }}>
                  <span style={{ fontSize: 20, lineHeight: 1, marginTop: 1 }}>✉</span>
                  <div>
                    <b style={{ fontSize: 14, color: '#92400e', display: 'block' }}>{t('account.verifyEmail')}</b>
                    <span style={{ fontSize: 13, color: '#78350f' }}>{t('account.verifyEmailSub')}</span>
                  </div>
                </div>
              </div>
            )}

            <div style={{ marginBottom: 18 }}>
              <SegmentedNav items={tabItems} activeKey={tab} size="sm" ariaLabel={t('account.title')} />
            </div>

            {/* Profile */}
            {tab === 'profile' && (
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
                      <label>{t('account.jobTitle')}</label>
                      <input className="input" value={formTitle} onChange={e => setFormTitle(e.target.value)} placeholder={t('account.jobTitlePlaceholder')} />
                    </div>
                  </div>
                  <div className="form-row">
                    <div className="form-field">
                      <div className="label-row"><label>{t('account.roleLabel')}</label><span className="lr-tag">{t('account.roleReadOnly')}</span></div>
                      <div className="field-static">
                        <Icons.sparkle size={15} style={{ color: 'var(--primary-ink)' }} /> {t(roleLabelKey)}
                        <span className="fs-lock"><Icons.lock size={13} /> {t('account.roleLocked')}</span>
                      </div>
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
                  <p className="pw-hint" style={{ marginTop: -4 }}>{t('account.roleNote')}.</p>
                  <button className="btn btn-primary" onClick={saveProfile} disabled={saving} style={{ marginTop: 4 }}>
                    <Icons.check size={17} /> {saving ? '…' : t('account.saveProfile')}
                  </button>
                </div>
              </div>
            )}

            {/* Security */}
            {tab === 'security' && (
              <div className="card">
                <div className="card-head"><div>
                  <div className="card-eyebrow">{t('account.security')}</div>
                  <div className="card-sub" style={{ marginTop: 2 }}>{t('account.securitySub')}</div>
                </div></div>
                <div className="card-body">
                  <div className="form-field">
                    <label>{t('account.currentPassword')}</label>
                    <div className="input-wrap">
                      <input className="input" type={showPw ? 'text' : 'password'} value={pw.cur} placeholder="••••••••"
                        autoComplete="current-password"
                        onChange={(e) => setPw({ ...pw, cur: e.target.value })} />
                      <button className="reveal-btn" onClick={() => setShowPw((v) => !v)} title={showPw ? t('account.hide') : t('account.show')}><Icons.eye size={17} /></button>
                    </div>
                  </div>
                  <div className="form-row">
                    <div className="form-field">
                      <label>{t('account.newPassword')}</label>
                      <input className="input" type={showPw ? 'text' : 'password'} value={pw.next} placeholder="••••••••"
                        autoComplete="new-password"
                        onChange={(e) => setPw({ ...pw, next: e.target.value })} />
                    </div>
                    <div className="form-field">
                      <label>{t('account.confirmPassword')}</label>
                      <input className="input" type={showPw ? 'text' : 'password'} value={pw.conf} placeholder="••••••••"
                        autoComplete="new-password"
                        onChange={(e) => setPw({ ...pw, conf: e.target.value })} />
                    </div>
                  </div>
                  <p className="pw-hint">{t('account.passwordHint')}</p>
                  <button className="btn btn-ghost" onClick={savePassword} disabled={pwSaving}>
                    <Icons.key size={17} /> {pwSaving ? '…' : t('account.updatePassword')}
                  </button>
                </div>
              </div>
            )}

            {/* Workspace */}
            {tab === 'workspace' && (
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
                  {canManageOrg && (
                    <div className="pref-row">
                      <div className="pr-txt"><b>{t('account.teams')}</b><span>{t('account.teamsSub')}</span></div>
                      <Link href="/org-admin?tab=teams" className="btn btn-ghost btn-sm" style={{ textDecoration: 'none' }}>
                        {t('account.manageTeams')}
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Preferences */}
            {tab === 'preferences' && (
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
                  <div className="pref-row">
                    <div className="pr-txt"><b>{t('account.language')}</b><span>{t('account.languageSub')}</span></div>
                    <div style={{ width: 160 }}>
                      <Select value={lang} onValueChange={changeLang} options={LANGS} ariaLabel={t('account.language')} />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Meet me */}
            {tab === 'meet' && (
              <div className="card">
                <div className="card-head"><div>
                  <div className="card-eyebrow">{t('account.tabMeet')}</div>
                  <div className="card-sub" style={{ marginTop: 2 }}>{t('account.meetSub')}</div>
                </div></div>
                <div className="card-body">
                  <div className="form-field">
                    <label>{t('account.meetLinkLabel')}</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input className="input mono" style={{ flex: 1 }} value={calLink}
                        placeholder="https://calendly.com/you/30min"
                        onChange={(e) => { setCalLink(e.target.value); setCalPreview(false) }} />
                      <button className="btn btn-ghost" onClick={copyCalLink} disabled={!calLink.trim()}>
                        {copied ? t('account.meetCopied') : <><Icons.copy size={15} /> {t('account.meetCopy')}</>}
                      </button>
                    </div>
                  </div>
                  <p className="pw-hint" style={{ marginTop: -8 }}>{t('account.meetHint')}</p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <button className="btn btn-primary" onClick={saveCalendarLink} disabled={calSaving}>
                      <Icons.check size={17} /> {calSaving ? '…' : t('account.meetSaveLink')}
                    </button>
                    <button className="btn btn-ghost" onClick={() => setCalPreview(v => !v)} disabled={!calUrl}>
                      {calPreview ? t('account.meetHidePreview') : t('account.meetPreview')}
                    </button>
                    <div style={{ flex: 1 }} />
                    {calUrl && (
                      <a href={calUrl} target="_blank" rel="noopener noreferrer"
                        style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--primary-ink)', textDecoration: 'none' }}>
                        {t('account.meetOpenLink')}
                      </a>
                    )}
                  </div>
                  <div style={{ marginTop: 16 }}>
                    {calPreview && calUrl ? (
                      <>
                        <iframe src={calUrl} title={t('account.meetLinkLabel')} className="meet-frame" />
                        <p className="pw-hint" style={{ marginTop: 8, marginBottom: 0 }}>{t('account.meetPreviewHint')}</p>
                      </>
                    ) : (
                      <div className="meet-placeholder mono">{t('account.meetPlaceholder')}</div>
                    )}
                  </div>
                </div>
              </div>
            )}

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

      {/* Change-photo modal */}
      <Modal open={photoOpen} onClose={cancelPhoto} title={t('account.profilePhoto')} subtitle={t('account.profilePhotoSub')} maxWidth={520}>
        <div className="photo-editor">
          <div className="photo-preview"><UserAvatar avatar={avatar} initials={initials} size={96} /></div>
          <div className="photo-actions">
            <div className="pa-btns">
              <button className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>
                <Icons.camera size={16} /> {t('account.uploadPhoto')}
              </button>
              {avatar?.type !== 'initials' && (
                <button className="btn btn-ghost btn-sm" onClick={() => setAvatar({ type: 'initials' })}>{t('account.useInitials')}</button>
              )}
            </div>
            <span className="pa-hint">{t('account.photoHint')}</span>
          </div>
          <input ref={fileRef} type="file" accept="image/*" onChange={onPickFile} style={{ display: 'none' }} />
        </div>
        <div className="avatar-gallery modal">
          {AVATARS.map((av) => {
            const sel = avatar?.type === 'art' && avatar.id === av.id
            return (
              <button key={av.id} className={`avatar-opt ${sel ? 'sel' : ''}`} onClick={() => setAvatar({ type: 'art', id: av.id })} title={av.id}>
                <AvatarArt av={av} size={56} />
                {sel && <span className="opt-check"><Icons.check size={11} /></span>}
              </button>
            )
          })}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={cancelPhoto}>{t('account.cancel')}</button>
          <button className="btn btn-primary" onClick={donePhoto}><Icons.check size={17} /> {t('account.done')}</button>
        </div>
      </Modal>

      <div className={`toast ${toastMsg ? 'show' : ''}`}>
        <span className="tc"><Icons.check size={16} /></span> {toastMsg}
      </div>
    </div>
  )
}

// useSearchParams requires a Suspense boundary for the static export build.
export default function AccountPageWrapper() {
  return (
    <Suspense fallback={null}>
      <AccountPage />
    </Suspense>
  )
}
