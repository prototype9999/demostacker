'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { isCloudEdition } from '@/lib/edition'
import { SEAT_UNIT_AMOUNT_USD } from '@/lib/billing/constants'
import { billingAuthHeaders } from '@/lib/billing/client-auth-header'
import { CLOUD_APP_URL, SITE_URL } from '@/lib/site'
import { Icons } from '@/components/studio/content/icons'
import type { Organization, ProfileRole } from '@/lib/org-types'

type State =
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'noOrg' }
  | { kind: 'notAdmin'; org: Pick<Organization, 'name'> }
  | { kind: 'subscribed'; org: Pick<Organization, 'id' | 'name' | 'seat_limit' | 'subscription_status'> }
  | { kind: 'ready'; org: Pick<Organization, 'id' | 'name' | 'seat_limit' | 'subscription_status'>; email: string }

const MAX_SEATS = 500

function clampSeats(n: number) {
  return Math.max(1, Math.min(MAX_SEATS, Math.round(n) || 1))
}

// Self-serve Cloud checkout. Signed-out visitors are sent through /login and
// back here; the org comes from the signed-in admin's profile, never from a
// pasted id. Stripe returns to this page with ?status=success|cancel.
export default function CheckoutPage() {
  const { t } = useTranslation()
  const c = (k: string, o?: Record<string, unknown>) => t(`checkout.${k}`, o)
  const cloud = useMemo(() => isCloudEdition(), [])

  const [state, setState] = useState<State>({ kind: 'loading' })
  const [seats, setSeats] = useState(5)
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const qs = new URLSearchParams(window.location.search)
    const s = Number(qs.get('seats'))
    if (s) setSeats(clampSeats(s))
    setStatus(qs.get('status'))

    if (!cloud || !supabase) {
      setState({ kind: 'unavailable' })
      return
    }
    const client = supabase
    ;(async () => {
      const { data } = await client.auth.getSession()
      const user = data.session?.user
      if (!user) {
        const back = `/checkout/?seats=${s ? clampSeats(s) : 5}`
        window.location.replace(`/login/?redirect=${encodeURIComponent(back)}`)
        return
      }
      const { data: profile } = await client
        .from('profiles')
        .select('organization_id, role, is_superadmin')
        .eq('id', user.id)
        .maybeSingle()
      if (!profile?.organization_id) {
        setState({ kind: 'noOrg' })
        return
      }
      const { data: org } = await client
        .from('organizations')
        .select('id, name, seat_limit, subscription_status')
        .eq('id', profile.organization_id)
        .maybeSingle()
      if (!org) {
        setState({ kind: 'noOrg' })
        return
      }
      const isAdmin = !!profile.is_superadmin || (profile.role as ProfileRole) === 'admin'
      if (!isAdmin) {
        setState({ kind: 'notAdmin', org })
        return
      }
      if (org.subscription_status === 'active' || org.subscription_status === 'trialing') {
        setState({ kind: 'subscribed', org })
        return
      }
      setEmail(user.email ?? '')
      setState({ kind: 'ready', org, email: user.email ?? '' })
    })().catch(() => setState({ kind: 'unavailable' }))
  }, [cloud])

  const post = useCallback(
    async (path: string, body: Record<string, unknown>) => {
      setError(null)
      setBusy(true)
      try {
        const res = await fetch(path, { method: 'POST', headers: await billingAuthHeaders(), body: JSON.stringify(body) })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.url) throw new Error(data.error || c('error'))
        window.location.href = data.url as string
      } catch (err) {
        setError(err instanceof Error ? err.message : c('error'))
        setBusy(false)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const startCheckout = () => {
    if (state.kind !== 'ready') return
    const origin = window.location.origin
    post('/api/billing/checkout', {
      organizationId: state.org.id,
      seats,
      customerEmail: email.trim() || undefined,
      successUrl: `${origin}/checkout/?status=success`,
      cancelUrl: `${origin}/checkout/?status=cancel&seats=${seats}`,
    })
  }

  const openPortal = () => {
    if (state.kind !== 'subscribed') return
    post('/api/billing/portal', { organizationId: state.org.id, returnUrl: `${window.location.origin}/checkout/` })
  }

  const total = seats * SEAT_UNIT_AMOUNT_USD

  let body: React.ReactNode
  if (status === 'success') {
    body = (
      <div className="card card-body" style={{ textAlign: 'center', padding: 40 }}>
        <div className="pp-check" aria-hidden><Icons.check size={22} /></div>
        <h2 className="pp-title">{c('success.title')}</h2>
        <p className="pp-text">{c('success.body')}</p>
        <div className="pp-actions" style={{ justifyContent: 'center' }}>
          <Link href="/studio/" className="btn btn-primary">{c('success.cta')}</Link>
        </div>
      </div>
    )
  } else if (state.kind === 'loading') {
    body = <div className="card card-body"><p className="pp-text" style={{ margin: 0 }}>{c('loading')}</p></div>
  } else if (state.kind === 'unavailable') {
    body = (
      <div className="card card-body">
        <h2 className="pp-title">{c('unavailable.title')}</h2>
        <p className="pp-text">{c('unavailable.body')}</p>
        <div className="pp-actions">
          <a href={`${CLOUD_APP_URL}/checkout/?seats=${seats}`} className="btn btn-primary">{c('unavailable.cta')}</a>
        </div>
      </div>
    )
  } else if (state.kind === 'noOrg') {
    body = (
      <div className="card card-body">
        <h2 className="pp-title">{c('noOrg.title')}</h2>
        <p className="pp-text">{c('noOrg.body')}</p>
      </div>
    )
  } else if (state.kind === 'notAdmin') {
    body = (
      <div className="card card-body">
        <h2 className="pp-title">{c('notAdmin.title')}</h2>
        <p className="pp-text">{c('notAdmin.body', { org: state.org.name })}</p>
      </div>
    )
  } else if (state.kind === 'subscribed') {
    body = (
      <div className="card card-body">
        <h2 className="pp-title">{c('subscribed.title', { org: state.org.name })}</h2>
        <p className="pp-text">{c('subscribed.body', { count: state.org.seat_limit })}</p>
        {error && <div className="pp-note" data-tone="error" role="alert">{error}</div>}
        <div className="pp-actions">
          <button type="button" className="btn btn-primary" onClick={openPortal} disabled={busy}>
            {busy ? c('redirecting') : c('subscribed.cta')}
          </button>
        </div>
      </div>
    )
  } else {
    body = (
      <div className="card card-body">
        <div className="card-eyebrow">{c('plan')}</div>
        <p className="pp-text">{c('forOrg', { org: state.org.name })}</p>

        {status === 'cancel' && <div className="pp-note">{c('cancelled')}</div>}

        <div style={{ marginTop: 22 }}>
          <div className="pp-seats-row">
            <label className="pp-label" htmlFor="pp-co-seats">{t('checkout.seats.label')}</label>
            <input
              id="pp-co-seats"
              className="input"
              type="number"
              min={1}
              max={MAX_SEATS}
              value={seats}
              onChange={(e) => setSeats(clampSeats(Number(e.target.value)))}
              style={{ width: 96, textAlign: 'right' }}
            />
          </div>
          <input className="pp-range" type="range" min={1} max={100} value={Math.min(seats, 100)} onChange={(e) => setSeats(Number(e.target.value))} aria-label={t('checkout.seats.label')} />
          <div className="pp-total">
            {c('seatMath', { count: seats, price: SEAT_UNIT_AMOUNT_USD })} = <b>${total.toLocaleString()}</b>{t('checkout.seats.perMonth')}
          </div>
        </div>

        <label className="pp-label" htmlFor="pp-co-email">{c('email')}</label>
        <input
          id="pp-co-email"
          className="input"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
        />

        {error && <div className="pp-note" data-tone="error" role="alert">{error}</div>}

        <button type="button" className="btn btn-primary pp-block" onClick={startCheckout} disabled={busy}>
          {busy ? c('redirecting') : c('cta')}
        </button>
        <p className="pp-foot-note">{c('secure')}</p>
      </div>
    )
  }

  return (
    <div className="pp-narrow">
      <header className="pp-head">
        <div className="card-eyebrow">{c('eyebrow')}</div>
        <h1>{c('title')}</h1>
      </header>
      {body}
      <a href={`${SITE_URL}/pricing/`} className="pp-back">← {c('backToPricing')}</a>
    </div>
  )
}
