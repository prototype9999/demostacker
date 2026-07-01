'use client'

import { Suspense, useEffect, useState, useCallback } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

// Auth handshake page for the DemoStacker browser extension. The extension opens
// this with `?ext=<extensionId>`. We read the signed-in user's Supabase session and
// hand the extension the access + refresh tokens via chrome.runtime.sendMessage,
// which background.js stores. The token is the user's normal session JWT, so every
// upload is RLS-scoped to this account. Choosing which demo to capture into now
// happens inside the extension's side panel, so this screen is a single Authorize.

type ChromeRuntime = {
  runtime: {
    sendMessage: (id: string, msg: unknown, cb: (resp?: { ok?: boolean }) => void) => void
    lastError?: { message?: string }
  }
}

function ExtensionAuth() {
  const { t } = useTranslation()
  const params = useSearchParams()

  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The extension id comes from the URL when opened via the popup's Connect
  // button (?ext=…). When opened from the in-app Connect/Re-capture buttons it's
  // absent, so we discover it from the extension's content script, which announces
  // chrome.runtime.id over same-origin postMessage.
  const [bridgeExtId, setBridgeExtId] = useState<string | null>(null)
  const extId = params.get('ext') ?? bridgeExtId

  useEffect(() => {
    if (params.get('ext')) return // already have it from the popup
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window) return
      const d = e.data
      if (d?.source === 'demostacker-extension' && d.type === 'EXT_ID' && d.extId) {
        setBridgeExtId(d.extId)
      }
    }
    window.addEventListener('message', onMessage)
    // Ask a few times to win the content-script load race.
    const ask = () => window.postMessage({ source: 'demostacker-app', type: 'EXT_WHO' }, window.location.origin)
    ask()
    const timers = [150, 400, 800].map((ms) => window.setTimeout(ask, ms))
    return () => {
      window.removeEventListener('message', onMessage)
      timers.forEach(clearTimeout)
    }
  }, [params])

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null)
      setLoading(false)
    })
  }, [])

  const authorize = useCallback(async () => {
    setError(null)
    const chrome = (window as unknown as { chrome?: ChromeRuntime }).chrome
    if (!extId || !chrome?.runtime?.sendMessage) {
      setError(t('studio.eaNoExt'))
      return
    }
    const id = extId
    if (!supabase) return
    setBusy(true)
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) {
      setBusy(false)
      setError(t('studio.eaSignInFirst'))
      return
    }
    const payload = {
      type: 'AUTH_TOKEN',
      accessToken: token,
      // The refresh token + expiry let the extension keep the session alive on its
      // own — the old flow stored only the access token, which expired in ~1h and
      // made every create/upload 401 (the "Could not create demo (401)" bug).
      refreshToken: data.session?.refresh_token,
      expiresAt: data.session?.expires_at,
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
      anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      appUrl: window.location.origin,
      // id is required by the extension to namespace Storage uploads under the
      // user (the media bucket's RLS keys on the first path segment).
      user: { id: user?.id, email: user?.email },
    }
    // The extension is MV3, so its service worker may be asleep. The first message
    // wakes it but can be lost ("Receiving end does not exist"), so retry with a
    // short backoff. Reading lastError marks it checked and suppresses the console error.
    const sendWithRetry = (msg: unknown, attempts = 4) =>
      new Promise<boolean>((resolve) => {
        const attempt = (n: number) => {
          chrome.runtime.sendMessage(id, msg, (resp) => {
            const failed = chrome.runtime?.lastError || !resp?.ok
            if (!failed) return resolve(true)
            if (n <= 1) return resolve(false)
            setTimeout(() => attempt(n - 1), (5 - n) * 200) // ~200/400/600ms
          })
        }
        attempt(attempts)
      })
    const ok = await sendWithRetry(payload)
    setBusy(false)
    if (ok) setDone(true)
    else setError(t('studio.eaNoExt'))
  }, [extId, user, t])

  return (
    <div className="cs-app flex items-center justify-center" style={{ minHeight: '70vh', color: 'var(--text)' }}>
      <div className="card" style={{ width: 420, maxWidth: '92vw' }}>
        <div className="card-body">
          <div className="flex items-center gap-3 mb-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/favicon.png" alt="" style={{ width: 40, height: 40, borderRadius: 10 }} />
            <div>
              <div style={{ fontSize: 16, fontWeight: 800 }}>{t('studio.eaTitle')}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('studio.eaBody')}</div>
            </div>
          </div>

          {loading ? (
            <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>{t('common.loading')}</p>
          ) : done ? (
            <div style={{ background: 'var(--green-soft)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
              <div style={{ fontWeight: 700, color: 'var(--green)' }}>{t('studio.eaSuccess')}</div>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '6px 0 0' }}>{t('studio.eaOpenExtensionHint')}</p>
            </div>
          ) : !user ? (
            <div>
              <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t('studio.eaSignInFirst')}</p>
              <a className="btn btn-primary mt-2" href={`/login?redirect=${encodeURIComponent('/extension-auth')}`}>{t('studio.eaSignIn')}</a>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 mb-4" style={{ fontSize: 13 }}>
                <span style={{ color: 'var(--text-muted)' }}>{t('studio.eaSignedInAs')}</span>
                <b>{user.email}</b>
              </div>

              <button className="btn btn-primary w-full" disabled={busy} onClick={authorize}>
                {busy ? t('common.loading') : t('studio.eaAuthorize')}
              </button>
              <p style={{ fontSize: 11.5, color: 'var(--text-dim)', margin: '8px 0 0' }}>{t('studio.eaAuthorizeHint')}</p>
              {error && <p style={{ fontSize: 12, color: 'var(--rose)', marginTop: 8 }}>{error}</p>}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function ExtensionAuthPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>Loading…</div>}>
      <ExtensionAuth />
    </Suspense>
  )
}
