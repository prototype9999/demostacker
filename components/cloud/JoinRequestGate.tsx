'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { isCloudEdition } from '@/lib/edition'
import { createMyWorkspace, getMyJoinRequest, type MyJoinRequest } from '@/lib/onboarding'

/**
 * Cloud self-serve: someone who asked to join their company's workspace has no
 * workspace until an admin approves. Show them where things stand instead of
 * an empty app. Accounts without a join request (including legacy users with
 * no workspace) pass straight through.
 */
export default function JoinRequestGate({ children }: { children: ReactNode }) {
  const { organization, isSuperadmin, loading, refreshProfile } = useOrg()
  const [request, setRequest] = useState<MyJoinRequest | null | undefined>(undefined)

  const needsCheck = isCloudEdition() && !loading && !organization && !isSuperadmin

  useEffect(() => {
    if (!needsCheck || !supabase) {
      setRequest(null)
      return
    }
    let cancelled = false
    let timer: number | undefined
    const client = supabase
    const check = () =>
      getMyJoinRequest(client).then((r) => {
        if (cancelled) return
        setRequest(r)
        // Only a pending request is worth re-checking (to pick up an approval
        // without a manual reload); everyone else is checked once.
        if (r?.status === 'pending') timer = window.setTimeout(check, 30000)
      })
    check()
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [needsCheck])

  // Approved while waiting: reload the profile once to pick up the workspace.
  const refreshed = useRef(false)
  useEffect(() => {
    if (request?.status === 'approved' && !organization && !refreshed.current) {
      refreshed.current = true
      refreshProfile()
    }
  }, [request?.status, organization, refreshProfile])

  if (!needsCheck || !request || request.status === 'approved') return <>{children}</>
  return <WaitingScreen request={request} onCreated={refreshProfile} />
}

function WaitingScreen({ request, onCreated }: { request: MyJoinRequest; onCreated: () => void }) {
  const { t } = useTranslation()
  const [company, setCompany] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const declined = request.status === 'declined'

  const create = async () => {
    if (!supabase) return
    setBusy(true)
    setError(null)
    try {
      await createMyWorkspace(supabase, company.trim())
      onCreated()
    } catch (err) {
      const msg = err instanceof Error ? err.message : ''
      setError(msg.includes('FREE_SIGNUP_DISABLED') ? t('onboarding.join.createUnavailable') : t('onboarding.join.createFailed'))
      setBusy(false)
    }
  }

  const signOut = async () => {
    await supabase?.auth.signOut()
    window.location.href = '/login/'
  }

  return (
    <div className="cs-app h-full overflow-auto" style={{ background: 'var(--bg)' }}>
      <div style={{ maxWidth: 520, margin: '0 auto', padding: '72px 24px' }}>
        <div className="card card-body">
          <div className="card-eyebrow">{t('onboarding.join.eyebrow')}</div>
          <h1 style={{ fontSize: 22, fontWeight: 800, margin: '6px 0 10px' }}>
            {declined ? t('onboarding.join.declinedTitle') : t('onboarding.join.pendingTitle', { org: request.organization_name })}
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 14, lineHeight: 1.6, margin: 0 }}>
            {declined ? t('onboarding.join.declinedBody', { org: request.organization_name }) : t('onboarding.join.pendingBody')}
          </p>

          <div style={{ borderTop: '1px solid var(--border)', margin: '22px 0 18px' }} />
          <p style={{ fontSize: 13, fontWeight: 600, margin: '0 0 8px' }}>{t('onboarding.join.createTitle')}</p>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, lineHeight: 1.5, margin: '0 0 12px' }}>{t('onboarding.join.createBody')}</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="input"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder={t('login.companyNamePlaceholder')}
              aria-label={t('login.companyName')}
              style={{ flex: 1 }}
            />
            <button type="button" className="btn btn-soft" onClick={create} disabled={busy}>
              {busy ? t('common.loading') : t('onboarding.join.createCta')}
            </button>
          </div>
          {error && <p role="alert" style={{ color: 'var(--rose)', fontSize: 13, margin: '10px 0 0' }}>{error}</p>}

          <div style={{ marginTop: 22 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={signOut}>{t('onboarding.join.signOut')}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
