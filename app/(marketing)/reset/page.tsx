'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import Image from 'next/image'
import Link from 'next/link'

const NAVY   = '#162447'
const ORANGE = '#F47B20'

// Landing page for the Supabase password-recovery link. The recovery email points
// here (redirectTo=…/reset/); the browser client (implicit flow, detectSessionInUrl)
// parses the token from the URL hash at init and establishes a recovery session.
// We then let the user pick a new password via supabase.auth.updateUser.
function ResetForm() {
  const router = useRouter()
  const { t } = useTranslation()

  // 'verifying' until we know whether a recovery session exists; then 'ready' (show
  // the form) or 'invalid' (expired/tampered link, or opened directly).
  const [status, setStatus] = useState<'verifying' | 'ready' | 'invalid'>('verifying')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!supabase) { setStatus('invalid'); return }
    const sb = supabase
    let settled = false
    const markReady = () => { settled = true; setStatus('ready') }

    // The client may consume the URL hash before this component mounts, so check the
    // current session directly…
    sb.auth.getSession().then(({ data }) => {
      if (data.session) markReady()
    })

    // …and also listen, to catch the race where the hash is still being parsed.
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (session && (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN')) markReady()
    })

    // Grace window: if no session materialized, the link is invalid/expired.
    const timer = setTimeout(() => { if (!settled) setStatus('invalid') }, 2500)

    return () => { sub.subscription.unsubscribe(); clearTimeout(timer) }
  }, [])

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      setError(null)
      if (password !== confirm) { setError(t('reset.mismatch')); return }
      if (password.length < 8) { setError(t('reset.tooShort')); return }
      if (!supabase) { setError(t('reset.invalidLink')); return }
      setSaving(true)
      try {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        setSuccess(t('reset.success'))
        // They now hold a valid session — send them into the app.
        setTimeout(() => router.push('/studio'), 1200)
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Something went wrong'
        setError(msg)
        setSaving(false)
      }
    },
    [password, confirm, router, t],
  )

  const inputStyle: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box',
    border: 'none', borderBottom: '1.5px solid rgba(22,36,71,0.2)',
    background: 'transparent', color: NAVY,
    fontSize: 15, padding: '8px 0 10px',
    outline: 'none', transition: 'border-color 0.2s',
    fontFamily: 'Inter, system-ui, sans-serif',
  }
  const labelStyle: React.CSSProperties = {
    display: 'block', fontSize: 10, fontWeight: 700,
    letterSpacing: '0.1em', textTransform: 'uppercase',
    color: 'rgba(22,36,71,0.5)', marginBottom: 6,
  }

  return (
    <div style={{
      display: 'flex', minHeight: '100dvh', background: '#fff',
      alignItems: 'center', justifyContent: 'center', padding: 56,
      fontFamily: 'Inter, system-ui, sans-serif',
    }}>
      <div style={{ width: '100%', maxWidth: 340 }}>
        <Link href="/" style={{ display: 'inline-block', textDecoration: 'none', marginBottom: 40 }}>
          <Image src="/favicon.png" alt="DemoStacker" width={52} height={52} priority />
        </Link>

        <h1 style={{ fontSize: 26, fontWeight: 800, color: NAVY, margin: '0 0 6px', letterSpacing: '-0.5px' }}>
          {t('reset.title')}
        </h1>
        <p style={{ fontSize: 14, color: 'rgba(22,36,71,0.5)', margin: '0 0 40px' }}>
          {status === 'invalid' ? t('reset.invalidLink') : t('reset.subtitle')}
        </p>

        {status === 'verifying' && (
          <p style={{ color: 'rgba(22,36,71,0.4)', fontSize: 14 }}>{t('reset.verifying')}</p>
        )}

        {status === 'invalid' && (
          <Link
            href="/login"
            style={{
              display: 'inline-block', padding: '13px 20px', borderRadius: 8,
              fontWeight: 700, fontSize: 13, letterSpacing: '0.06em', textTransform: 'uppercase',
              background: ORANGE, color: '#fff', textDecoration: 'none',
            }}
          >
            {t('reset.requestNew')}
          </Link>
        )}

        {status === 'ready' && (
          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 28 }}>
              <label style={labelStyle}>{t('reset.newPassword')}</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                minLength={8}
                placeholder="••••••••"
                style={inputStyle}
                onFocus={e => { e.currentTarget.style.borderBottomColor = ORANGE }}
                onBlur={e => { e.currentTarget.style.borderBottomColor = 'rgba(22,36,71,0.2)' }}
              />
            </div>
            <div style={{ marginBottom: 36 }}>
              <label style={labelStyle}>{t('reset.confirmPassword')}</label>
              <input
                type="password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                required
                minLength={8}
                placeholder="••••••••"
                style={inputStyle}
                onFocus={e => { e.currentTarget.style.borderBottomColor = ORANGE }}
                onBlur={e => { e.currentTarget.style.borderBottomColor = 'rgba(22,36,71,0.2)' }}
              />
            </div>

            {error && (
              <div style={{
                marginBottom: 20, padding: '10px 14px', borderRadius: 8,
                background: 'rgba(239,68,68,0.08)', color: '#dc2626',
                fontSize: 13, borderLeft: '3px solid #dc2626',
              }}>
                {error}
              </div>
            )}
            {success && (
              <div style={{
                marginBottom: 20, padding: '10px 14px', borderRadius: 8,
                background: 'rgba(34,197,94,0.08)', color: '#16a34a',
                fontSize: 13, borderLeft: '3px solid #16a34a',
              }}>
                {success}
              </div>
            )}

            <button
              type="submit"
              disabled={saving || !!success}
              style={{
                width: '100%', padding: '13px 0', borderRadius: 8,
                fontWeight: 700, fontSize: 13, letterSpacing: '0.06em',
                textTransform: 'uppercase', cursor: 'pointer', transition: 'opacity 0.15s',
                background: ORANGE, color: '#fff', border: '1.5px solid transparent',
                opacity: saving || success ? 0.6 : 1,
              } as React.CSSProperties}
            >
              {saving ? t('reset.submitting') : t('reset.submit')}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

export default function ResetPage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff' }}>
        <div style={{ color: 'rgba(22,36,71,0.4)', fontSize: 14 }}>Loading…</div>
      </div>
    }>
      <ResetForm />
    </Suspense>
  )
}
