'use client'

import { Suspense, useState, useCallback, useEffect, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import PrivacyLink from '@/components/PrivacyLink'
import { PRIVACY_URL } from '@/lib/site'
import { supabase } from '@/lib/supabase'
import { isCloudEdition } from '@/lib/edition'
import Image from 'next/image'
import Link from 'next/link'

const NAVY   = '#162447'
const ORANGE = '#F47B20'

// Only honor same-origin relative paths, never absolute/external URLs (open-redirect guard).
function safeRedirect(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/studio'
}

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirect = safeRedirect(searchParams.get('redirect'))
  const { t } = useTranslation()

  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(
    searchParams.get('mode') === 'signup' || searchParams.get('mode') === 'free' ? 'signup' : 'signin'
  )
  // Cloud self-serve: sign up without a company code into a new workspace on a
  // free trial. Only offered when the deployment is Cloud AND the database has
  // self-serve enabled (app_settings.self_serve_signup) — self-hosted installs
  // keep the invite-code-only flow.
  const [freeAvailable, setFreeAvailable] = useState(false)
  const [joinWithCode, setJoinWithCode] = useState(!!searchParams.get('code'))
  useEffect(() => {
    if (!supabase || !isCloudEdition()) return
    supabase.rpc('free_signup_enabled').then(({ data }) => setFreeAvailable(data === true), () => {})
  }, [])
  const freeSignup = mode === 'signup' && freeAvailable && !joinWithCode
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [companyCode, setCompanyCode] = useState(searchParams.get('code') ?? '')
  const [error, setError] = useState<string | null>(
    searchParams.get('disabled') === '1' ? t('login.accountDisabled') : null,
  )
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)
  // Free sign-up: the email's company already has a workspace → offer to
  // request to join it or to start a separate workspace anyway.
  const [workspaceFound, setWorkspaceFound] = useState(false)
  const workspacePromptRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (workspaceFound) workspacePromptRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [workspaceFound])

  // Self-serve sign-up: 'new' starts a free-trial workspace (the person becomes
  // its admin); 'join' asks the company's existing workspace to let them in.
  const selfServeSignUp = useCallback(
    async (choice: 'new' | 'join') => {
      if (!supabase) return
      const { data: signUpData, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            signup_mode: choice === 'join' ? 'join_request' : 'free',
            full_name: fullName.trim(),
            company_name: companyName.trim(),
          },
          emailRedirectTo: `${window.location.origin}/login`,
        },
      })
      if (error) throw error
      setWorkspaceFound(false)
      if (signUpData?.session) {
        router.push(choice === 'join' ? '/studio/' : (redirect === '/studio' || redirect === '/studio/' ? '/studio/welcome/' : redirect))
        return
      }
      setSuccess(choice === 'join' ? t('login.free.requestSent') : t('login.free.created'))
      setMode('signin')
    },
    [email, password, fullName, companyName, redirect, router, t],
  )

  const chooseWorkspace = useCallback(
    async (choice: 'new' | 'join') => {
      setError(null)
      setLoading(true)
      try {
        await selfServeSignUp(choice)
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : t('login.somethingWrong'))
      } finally {
        setLoading(false)
      }
    },
    [selfServeSignUp, t],
  )

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      setError(null)
      setSuccess(null)
      setLoading(true)
      try {
        if (!supabase) throw new Error('Auth service not configured. Add Supabase environment variables to Vercel.')
        if (mode === 'reset') {
          // Trailing slash matches the static export's canonical path so the
          // token-bearing URL hash lands on /reset/ with no redirect hops.
          const { error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: `${window.location.origin}/reset/`,
          })
          if (error) throw error
          // Generic message on purpose — never confirm whether the email exists.
          setSuccess(t('login.resetSent'))
          return
        }
        if (mode === 'signup' && freeSignup) {
          // Any valid email may start a trial. Spot an existing company
          // workspace by domain; personal mailbox domains never match.
          // The DB trigger stays the authoritative gate.
          const { data: status, error: statusError } = await supabase.rpc('signup_email_status', { p_email: email.trim() })
          if (statusError) throw statusError
          if (status?.workspace) { setWorkspaceFound(true); return }
          await selfServeSignUp('new')
          return
        }
        if (mode === 'signup') {
          // A valid company code is required to join a workspace. Pre-check it so we
          // can show a friendly error; the DB trigger remains the authoritative gate.
          const code = companyCode.trim()
          const { data: check, error: checkError } = await supabase.rpc('check_company_code', { code })
          if (checkError) throw checkError
          if (!check?.valid) { setError(t('login.invalidCode')); return }
          if (check.seatsAvailable === false) { setError(t('login.seatsFull')); return }
          const { data: signUpData, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
              data: {
                company_code: code,
                full_name: fullName.trim(),
                company_name: companyName.trim(),
              },
              emailRedirectTo: `${window.location.origin}/login`,
            },
          })
          if (error) throw error

          // Supabase returned a session immediately (email confirmation disabled
          // in Auth settings) — go straight into the app.
          if (signUpData?.session) {
            router.push(redirect === '/studio' || redirect === '/studio/' ? '/studio/welcome/' : redirect)
            return
          }

          // No immediate session: show success, switch to sign-in tab, then
          // attempt auto sign-in after 2.5 s. Succeeds once the user confirms
          // their email; they can also sign in manually after confirming.
          setSuccess(t('login.accountCreated'))
          setMode('signin')
          const sc = supabase
          setTimeout(async () => {
            const { error: siErr } = await sc.auth.signInWithPassword({ email, password })
            if (!siErr) router.push(redirect === '/studio' || redirect === '/studio/' ? '/studio/welcome/' : redirect)
          }, 2500)
        } else {
          const { error } = await supabase.auth.signInWithPassword({ email, password })
          if (error) throw error
          router.push(redirect)
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Something went wrong'
        setError(msg.toLowerCase().includes('rate limit')
          ? 'Too many attempts. Please wait a few minutes and try again.'
          : msg)
      } finally {
        setLoading(false)
      }
    },
    [mode, freeSignup, email, password, fullName, companyName, companyCode, redirect, router, t, selfServeSignUp],
  )

  const switchMode = useCallback(() => {
    setMode(m => m === 'signin' ? 'signup' : 'signin')
    setError(null)
    setSuccess(null)
  }, [])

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
    <div className="login-root" style={{ display: 'flex', minHeight: '100dvh', fontFamily: 'Inter, system-ui, sans-serif' }}>

      {/* ── Left panel ── */}
      <div className="login-pane-form" style={{
        flex: '0 0 44%', background: '#fff',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        padding: '56px', overflowY: 'auto',
      }}>
        {/* Centered content block */}
        <div style={{ width: '100%', maxWidth: 340 }}>

          {/* Logo */}
          <Link href="/" style={{ display: 'inline-block', textDecoration: 'none', marginBottom: 40 }}>
            <Image src="/favicon.png" alt="DemoStacker" width={52} height={52} priority />
          </Link>

          <h1 style={{ fontSize: 26, fontWeight: 800, color: NAVY, margin: '0 0 6px', letterSpacing: '-0.5px' }}>
            {mode === 'signin' ? 'Welcome back' : freeSignup ? t('login.free.title') : mode === 'signup' ? 'Create account' : t('login.resetTitle')}
          </h1>
          <p style={{ fontSize: 14, color: 'rgba(22,36,71,0.5)', margin: '0 0 40px' }}>
            {mode === 'signin' ? 'Sign in to access your demo hub.' : freeSignup ? t('login.free.subtitle') : mode === 'signup' ? 'Set up your DemoStacker account.' : t('login.resetSubtitle')}
          </p>

          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 28 }}>
              <label style={labelStyle}>Email</label>
              <input
                type="email"
                value={email}
                onChange={e => { setEmail(e.target.value); setWorkspaceFound(false) }}
                required
                placeholder="you@example.com"
                style={inputStyle}
                onFocus={e => { e.currentTarget.style.borderBottomColor = ORANGE }}
                onBlur={e => { e.currentTarget.style.borderBottomColor = 'rgba(22,36,71,0.2)' }}
              />
              {freeSignup && (
                <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '8px 0 0', lineHeight: 1.5 }}>
                  {t('login.free.workEmailHint')}
                </p>
              )}
            </div>

            {mode !== 'reset' && (
              <div style={{ marginBottom: mode === 'signup' ? 28 : 12 }}>
                <label style={labelStyle}>Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                  minLength={6}
                  style={inputStyle}
                  onFocus={e => { e.currentTarget.style.borderBottomColor = ORANGE }}
                  onBlur={e => { e.currentTarget.style.borderBottomColor = 'rgba(22,36,71,0.2)' }}
                />
              </div>
            )}

            {mode === 'signin' && (
              <div style={{ marginBottom: 36, textAlign: 'right' }}>
                <button
                  type="button"
                  onClick={() => { setMode('reset'); setError(null); setSuccess(null) }}
                  style={{
                    background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                    fontSize: 12.5, fontWeight: 600, color: ORANGE,
                    fontFamily: 'Inter, system-ui, sans-serif',
                  }}
                >
                  {t('login.forgotPassword')}
                </button>
              </div>
            )}

            {mode === 'signup' && (
              <>
                <div style={{ marginBottom: 28 }}>
                  <label style={labelStyle}>{t('login.name')}</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    required
                    placeholder={t('login.namePlaceholder')}
                    style={inputStyle}
                    onFocus={e => { e.currentTarget.style.borderBottomColor = ORANGE }}
                    onBlur={e => { e.currentTarget.style.borderBottomColor = 'rgba(22,36,71,0.2)' }}
                  />
                </div>
                <div style={{ marginBottom: 28 }}>
                  <label style={labelStyle}>{t('login.companyName')}</label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={e => setCompanyName(e.target.value)}
                    required
                    placeholder={t('login.companyNamePlaceholder')}
                    style={inputStyle}
                    onFocus={e => { e.currentTarget.style.borderBottomColor = ORANGE }}
                    onBlur={e => { e.currentTarget.style.borderBottomColor = 'rgba(22,36,71,0.2)' }}
                  />
                </div>
                {!freeSignup && (
                  <div style={{ marginBottom: freeAvailable ? 12 : 36 }}>
                    <label style={labelStyle}>{t('login.companyCode')}</label>
                    <input
                      type="text"
                      value={companyCode}
                      onChange={e => setCompanyCode(e.target.value)}
                      required
                      placeholder={t('login.companyCodePlaceholder')}
                      style={inputStyle}
                      onFocus={e => { e.currentTarget.style.borderBottomColor = ORANGE }}
                      onBlur={e => { e.currentTarget.style.borderBottomColor = 'rgba(22,36,71,0.2)' }}
                    />
                  </div>
                )}
                {freeAvailable && (
                  <div style={{ marginBottom: 36 }}>
                    {freeSignup && (
                      <p style={{ fontSize: 12.5, color: 'rgba(22,36,71,0.55)', margin: '0 0 8px', lineHeight: 1.5 }}>
                        {t('login.free.terms')}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => { setJoinWithCode(v => !v); setError(null) }}
                      style={{
                        background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                        fontSize: 12.5, fontWeight: 600, color: ORANGE,
                        fontFamily: 'Inter, system-ui, sans-serif',
                      }}
                    >
                      {freeSignup ? t('login.free.haveCode') : t('login.free.startFree')}
                    </button>
                  </div>
                )}
              </>
            )}

            {freeSignup && workspaceFound && (
              <div ref={workspacePromptRef} style={{
                marginBottom: 20, padding: '14px 16px', borderRadius: 10,
                background: 'rgba(250,122,5,0.07)', border: '1px solid rgba(250,122,5,0.35)',
                color: NAVY, fontSize: 13, lineHeight: 1.5,
              }}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>{t('login.free.workspaceExists.title')}</div>
                <div style={{ color: 'rgba(22,36,71,0.7)', marginBottom: 12 }}>{t('login.free.workspaceExists.body')}</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => chooseWorkspace('join')}
                    style={{
                      padding: '8px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                      background: ORANGE, color: '#fff', fontWeight: 700, fontSize: 13,
                      opacity: loading ? 0.6 : 1, fontFamily: 'Inter, system-ui, sans-serif',
                    }}
                  >
                    {t('login.free.workspaceExists.join')}
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => chooseWorkspace('new')}
                    style={{
                      padding: '8px 14px', borderRadius: 8, cursor: 'pointer',
                      background: 'transparent', color: NAVY, fontWeight: 600, fontSize: 13,
                      border: '1.5px solid rgba(22,36,71,0.25)', fontFamily: 'Inter, system-ui, sans-serif',
                    }}
                  >
                    {t('login.free.workspaceExists.createNew')}
                  </button>
                </div>
              </div>
            )}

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

            {/* Action buttons */}
            {mode === 'reset' ? (
              <>
                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    width: '100%', padding: '13px 0', borderRadius: 8,
                    fontWeight: 700, fontSize: 13, letterSpacing: '0.06em',
                    textTransform: 'uppercase', cursor: 'pointer', transition: 'opacity 0.15s',
                    background: ORANGE, color: '#fff', border: '1.5px solid transparent',
                    opacity: loading ? 0.6 : 1,
                  } as React.CSSProperties}
                >
                  {loading ? t('login.resetSending') : t('login.resetSend')}
                </button>
                <div style={{ marginTop: 18, textAlign: 'center' }}>
                  <button
                    type="button"
                    onClick={() => { setMode('signin'); setError(null); setSuccess(null) }}
                    style={{
                      background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                      fontSize: 13, fontWeight: 600, color: NAVY,
                      fontFamily: 'Inter, system-ui, sans-serif',
                    }}
                  >
                    {t('login.backToSignIn')}
                  </button>
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', gap: 12 }}>
                <button
                  type={mode === 'signin' ? 'submit' : 'button'}
                  onClick={mode === 'signup' ? switchMode : undefined}
                  disabled={loading && mode === 'signin'}
                  style={{
                    flex: 1, padding: '13px 0', borderRadius: 8,
                    fontWeight: 700, fontSize: 13, letterSpacing: '0.06em',
                    textTransform: 'uppercase', cursor: 'pointer', transition: 'opacity 0.15s',
                    background: mode === 'signin' ? ORANGE : 'transparent',
                    color: mode === 'signin' ? '#fff' : NAVY,
                    border: mode === 'signin' ? '1.5px solid transparent' : `1.5px solid rgba(22,36,71,0.25)`,
                    opacity: loading && mode === 'signin' ? 0.6 : 1,
                  } as React.CSSProperties}
                >
                  {loading && mode === 'signin' ? 'Signing in…' : 'Sign In'}
                </button>

                <button
                  type={mode === 'signup' ? 'submit' : 'button'}
                  onClick={mode === 'signin' ? switchMode : undefined}
                  disabled={loading && mode === 'signup'}
                  style={{
                    flex: 1, padding: '13px 0', borderRadius: 8,
                    fontWeight: 700, fontSize: 13, letterSpacing: '0.06em',
                    textTransform: 'uppercase', cursor: 'pointer', transition: 'opacity 0.15s',
                    background: mode === 'signup' ? ORANGE : 'transparent',
                    color: mode === 'signup' ? '#fff' : NAVY,
                    border: mode === 'signup' ? '1.5px solid transparent' : `1.5px solid rgba(22,36,71,0.25)`,
                    opacity: loading && mode === 'signup' ? 0.6 : 1,
                  } as React.CSSProperties}
                >
                  {loading && mode === 'signup' ? 'Creating…' : freeSignup ? t('login.free.cta') : 'Create Account'}
                </button>
              </div>
            )}
            {mode === 'signup' && PRIVACY_URL && (
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '16px 0 0', lineHeight: 1.5 }}>
                {t('login.privacyNote')} <PrivacyLink />
              </p>
            )}
          </form>
        </div>
      </div>

      {/* ── Right panel (brand) — hidden on mobile ── */}
      <div className="login-pane-brand" style={{
        flex: 1, background: NAVY,
        display: 'flex', flexDirection: 'column', justifyContent: 'center',
        padding: '56px 64px', position: 'relative', overflow: 'hidden',
      }}>
        {/* Decorative circles */}
        <div style={{
          position: 'absolute', top: -120, right: -120, width: 440, height: 440,
          borderRadius: '50%', background: 'rgba(244,123,32,0.12)', pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute', bottom: -100, left: -80, width: 360, height: 360,
          borderRadius: '50%', background: 'rgba(244,123,32,0.08)', pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute', top: '40%', right: '10%', width: 180, height: 180,
          borderRadius: '50%', background: 'rgba(244,123,32,0.06)', pointerEvents: 'none',
        }} />

        {/* Content */}
        <div style={{ position: 'relative' }}>
          <Image src="/favicon.png" alt="DemoStacker" width={96} height={96} style={{ borderRadius: 20 }} />

          <p style={{
            marginTop: 36, fontSize: 11, fontWeight: 700,
            letterSpacing: '0.14em', textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.5)',
          }}>
            Welcome to
          </p>

          <p style={{
            marginTop: 8, marginBottom: 18,
            fontSize: 36, fontWeight: 800, letterSpacing: '-0.5px', lineHeight: 1.1,
          }}>
            <span style={{ color: '#ffffff' }}>Demo</span>
            <span style={{ color: ORANGE }}>Stacker</span>
          </p>

          <p style={{ fontSize: 16, color: 'rgba(255,255,255,0.6)', maxWidth: 340, lineHeight: 1.65 }}>
            Organize your demo content, annotate live, and calculate ROI — so every customer conversation lands.
          </p>

          <div style={{ marginTop: 40, display: 'flex', gap: 20 }}>
            {['Demo Hub', 'Live Annotation', 'ROI Calculator'].map(label => (
              <div key={label} style={{
                fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.45)',
                padding: '6px 14px', borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.15)',
                whiteSpace: 'nowrap',
              }}>
                {label}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff' }}>
        <div style={{ color: 'rgba(22,36,71,0.4)', fontSize: 14 }}>Loading…</div>
      </div>
    }>
      <LoginForm />
    </Suspense>
  )
}
