'use client'

import { Suspense, useState, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import Image from 'next/image'

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirect = searchParams.get('redirect') || '/hub'
  const { t } = useTranslation()

  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      setError(null)
      setSuccess(null)
      setLoading(true)

      try {
        if (!supabase) throw new Error('Auth service not configured. Add Supabase environment variables to Vercel.')
        if (mode === 'signup') {
          const { error } = await supabase.auth.signUp({ email, password })
          if (error) throw error
          setSuccess(t('login.accountCreated'))
          setMode('signin')
        } else {
          const { error } = await supabase.auth.signInWithPassword({ email, password })
          if (error) throw error
          router.push(redirect)
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Something went wrong'
        if (msg.toLowerCase().includes('rate limit')) {
          setError('Too many signup attempts. Please wait a few minutes and try again, or contact support.')
        } else {
          setError(msg)
        }
      } finally {
        setLoading(false)
      }
    },
    [mode, email, password, redirect, router, t],
  )

  return (
    <div className="w-full max-w-sm">
      {/* Logo */}
      <div className="flex justify-center mb-8">
        <Image src="/demostack_favicon.png" alt="DemoStacker" width={72} height={72} priority />
      </div>

      {/* Card */}
      <div
        className="rounded-2xl p-8"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <h1 className="text-xl font-bold mb-1" style={{ color: 'var(--text)' }}>
          {mode === 'signin' ? t('login.signIn') : t('login.createAccount')}
        </h1>
        <p className="text-sm mb-6" style={{ color: 'var(--text-muted)' }}>
          {mode === 'signin'
            ? t('login.accessHub')
            : t('login.setupAccount')}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-muted)' }}>
              {t('login.email')}
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder={t('login.emailPlaceholder')}
              className="w-full rounded-lg px-4 py-2.5 text-sm focus:outline-none transition-colors"
              style={{
                background: 'var(--input-bg)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
              }}
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-muted)' }}>
              {t('login.password')}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="••••••••"
              minLength={6}
              className="w-full rounded-lg px-4 py-2.5 text-sm focus:outline-none transition-colors"
              style={{
                background: 'var(--input-bg)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
              }}
            />
          </div>

          {error && (
            <p className="text-sm rounded-lg px-3 py-2" style={{ background: 'rgba(239,68,68,0.1)', color: '#f87171' }}>
              {error}
            </p>
          )}

          {success && (
            <p className="text-sm rounded-lg px-3 py-2" style={{ background: 'rgba(34,197,94,0.1)', color: '#4ade80' }}>
              {success}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg font-semibold text-sm transition-all disabled:opacity-60"
            style={{ backgroundColor: '#6366F1', color: '#fff' }}
          >
            {loading
              ? t('login.pleaseWait')
              : mode === 'signin'
              ? t('login.signIn')
              : t('login.createAccount')}
          </button>
        </form>

        <p className="mt-5 text-center text-sm" style={{ color: 'var(--text-dim)' }}>
          {mode === 'signin' ? t('login.noAccount') + ' ' : t('login.hasAccount') + ' '}
          <button
            onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); setSuccess(null) }}
            className="font-medium transition-colors"
            style={{ color: '#6366F1' }}
          >
            {mode === 'signin' ? t('login.signUp') : t('login.signIn')}
          </button>
        </p>
      </div>

      <p className="mt-6 text-center text-xs" style={{ color: 'var(--text-dim)' }}>
        <a href="/admin" className="hover:underline">{t('login.adminPanel')}</a>
      </p>
    </div>
  )
}

export default function LoginPage() {
  const { t } = useTranslation()
  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{ background: 'var(--bg)' }}
    >
      <Suspense fallback={<div style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</div>}>
        <LoginForm />
      </Suspense>
    </div>
  )
}
