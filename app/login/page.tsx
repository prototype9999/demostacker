'use client'

import { Suspense, useState, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import Image from 'next/image'

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirect = searchParams.get('redirect') || '/admin'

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
          setSuccess('Account created! Check your email to confirm, then sign in.')
          setMode('signin')
        } else {
          const { error } = await supabase.auth.signInWithPassword({ email, password })
          if (error) throw error
          router.push(redirect)
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Something went wrong')
      } finally {
        setLoading(false)
      }
    },
    [mode, email, password, redirect, router],
  )

  return (
    <div className="w-full max-w-sm">
      {/* Logo */}
      <div className="flex justify-center mb-8">
        <Image src="/strategy-logo.svg" alt="Strategy" width={140} height={32} priority />
      </div>

      {/* Card */}
      <div
        className="rounded-2xl p-8"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <h1 className="text-xl font-bold mb-1" style={{ color: 'var(--text)' }}>
          {mode === 'signin' ? 'Sign in to Admin' : 'Create account'}
        </h1>
        <p className="text-sm mb-6" style={{ color: 'var(--text-muted)' }}>
          {mode === 'signin'
            ? 'Access the Demo Hub admin panel'
            : 'Set up your Demo Hub account'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-muted)' }}>
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@example.com"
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
              Password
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
            style={{ backgroundColor: '#C87530', color: '#fff' }}
          >
            {loading
              ? 'Please wait…'
              : mode === 'signin'
              ? 'Sign in'
              : 'Create account'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm" style={{ color: 'var(--text-dim)' }}>
          {mode === 'signin' ? "Don't have an account? " : 'Already have an account? '}
          <button
            onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); setSuccess(null) }}
            className="font-medium transition-colors"
            style={{ color: '#C87530' }}
          >
            {mode === 'signin' ? 'Sign up' : 'Sign in'}
          </button>
        </p>
      </div>

      <p className="mt-6 text-center text-xs" style={{ color: 'var(--text-dim)' }}>
        <a href="/" className="hover:underline">← Back to Demo Hub</a>
      </p>
    </div>
  )
}

export default function LoginPage() {
  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{ background: 'var(--bg)' }}
    >
      <Suspense fallback={<div style={{ color: 'var(--text-muted)' }}>Loading…</div>}>
        <LoginForm />
      </Suspense>
    </div>
  )
}
