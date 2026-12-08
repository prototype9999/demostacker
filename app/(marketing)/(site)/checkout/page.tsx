'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { isCloudEdition } from '@/lib/edition'
import { SEAT_UNIT_AMOUNT_USD } from '@/lib/billing/constants'
import { billingAuthHeaders } from '@/lib/billing/client-auth-header'
import { CLOUD_URL } from '@/lib/marketing/site'
import { IconArrow, IconCheck } from '@/components/marketing/icons'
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
  const c = (k: string, o?: Record<string, unknown>) => t(`marketing.checkout.${k}`, o)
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
      <div className="mkt-card" style={{ textAlign: 'center', padding: 44 }}>
        <div className="mkt-icon" style={{ margin: '0 auto 18px' }}><IconCheck /></div>
        <h2 className="mkt-h3" style={{ fontSize: 24 }}>{c('success.title')}</h2>
        <p className="mkt-body">{c('success.body')}</p>
        <div className="mkt-actions" style={{ marginTop: 24 }}>
          <Link href="/studio/" className="mkt-btn mkt-btn-primary">{c('success.cta')} <IconArrow size={18} /></Link>
        </div>
      </div>
    )
  } else if (state.kind === 'loading') {
    body = <div className="mkt-card"><p className="mkt-body">{c('loading')}</p></div>
  } else if (state.kind === 'unavailable') {
    body = (
      <div className="mkt-card">
        <h2 className="mkt-h3">{c('unavailable.title')}</h2>
        <p className="mkt-body">{c('unavailable.body')}</p>
        <div className="mkt-actions" style={{ justifyContent: 'flex-start', marginTop: 22 }}>
          <a href={`${CLOUD_URL}/checkout/?seats=${seats}`} className="mkt-btn mkt-btn-primary">{c('unavailable.cta')}</a>
        </div>
      </div>
    )
  } else if (state.kind === 'noOrg') {
    body = (
      <div className="mkt-card">
        <h2 className="mkt-h3">{c('noOrg.title')}</h2>
        <p className="mkt-body">{c('noOrg.body')}</p>
      </div>
    )
  } else if (state.kind === 'notAdmin') {
    body = (
      <div className="mkt-card">
        <h2 className="mkt-h3">{c('notAdmin.title')}</h2>
        <p className="mkt-body">{c('notAdmin.body', { org: state.org.name })}</p>
      </div>
    )
  } else if (state.kind === 'subscribed') {
    body = (
      <div className="mkt-card">
        <h2 className="mkt-h3">{c('subscribed.title', { org: state.org.name })}</h2>
        <p className="mkt-body">{c('subscribed.body', { count: state.org.seat_limit })}</p>
        {error && <div className="mkt-banner" data-tone="error" style={{ margin: '18px 0 0' }}>{error}</div>}
        <div className="mkt-actions" style={{ justifyContent: 'flex-start', marginTop: 22 }}>
          <button type="button" className="mkt-btn mkt-btn-primary" onClick={openPortal} disabled={busy}>
            {busy ? c('redirecting') : c('subscribed.cta')}
          </button>
        </div>
      </div>
    )
  } else {
    body = (
      <div className="mkt-card mkt-plan" data-featured="true">
        <div className="mkt-plan-name">{c('plan')}</div>
        <p className="mkt-plan-desc" style={{ minHeight: 0 }}>{c('forOrg', { org: state.org.name })}</p>

        {status === 'cancel' && <div className="mkt-banner" data-tone="info">{c('cancelled')}</div>}

        <div className="mkt-seats">
          <div className="mkt-seats-row">
            <label htmlFor="mkt-co-seats">{t('marketing.pricing.seats.label')}</label>
            <input
              id="mkt-co-seats"
              type="number"
              min={1}
              max={MAX_SEATS}
              value={seats}
              onChange={(e) => setSeats(clampSeats(Number(e.target.value)))}
              className="mkt-lang"
              style={{ width: 96, textAlign: 'right', color: 'var(--text)', background: 'var(--input-bg)' }}
            />
          </div>
          <input type="range" min={1} max={100} value={Math.min(seats, 100)} onChange={(e) => setSeats(Number(e.target.value))} aria-label={t('marketing.pricing.seats.label')} />
          <div className="mkt-seats-total">
            {c('seatMath', { count: seats, price: SEAT_UNIT_AMOUNT_USD })} = <b>${total.toLocaleString()}</b>{t('marketing.pricing.seats.perMonth')}
          </div>
        </div>

        <label htmlFor="mkt-co-email" style={{ fontSize: 13.5, fontWeight: 700, display: 'block', marginBottom: 6 }}>{c('email')}</label>
        <input
          id="mkt-co-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          style={{
            width: '100%', padding: '12px 14px', borderRadius: 'var(--r-sm)', border: '1px solid var(--border)',
            background: 'var(--input-bg)', color: 'var(--text)', font: 'inherit', marginBottom: 18,
          }}
        />

        {error && <div className="mkt-banner" data-tone="error" style={{ marginBottom: 18 }}>{error}</div>}

        <button type="button" className="mkt-btn mkt-btn-primary mkt-btn-block mkt-btn-lg" onClick={startCheckout} disabled={busy}>
          {busy ? c('redirecting') : c('cta')} {!busy && <IconArrow size={18} />}
        </button>
        <p className="mkt-plan-foot">{c('secure')}</p>
      </div>
    )
  }

  return (
    <>
      <section className="mkt-page-hero" style={{ paddingBottom: 36 }}>
        <div className="mkt-wrap" style={{ position: 'relative' }}>
          <span className="mkt-eyebrow">{c('eyebrow')}</span>
          <h1 className="mkt-h1">{c('title')}</h1>
        </div>
      </section>
      <section className="mkt-wrap" style={{ maxWidth: 560 }}>
        {body}
        <p style={{ textAlign: 'center', marginTop: 20 }}>
          <Link href="/pricing/" className="mkt-text-link">← {c('backToPricing')}</Link>
        </p>
      </section>
    </>
  )
}
