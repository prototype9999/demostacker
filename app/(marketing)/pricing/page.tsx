'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { SEAT_UNIT_AMOUNT_USD } from '@/lib/billing/constants'
import { billingAuthHeaders } from '@/lib/billing/client-auth-header'
import { isCloudEdition } from '@/lib/edition'
import MarketingShell from '@/components/marketing/MarketingShell'

export default function PricingPage() {
  const { t } = useTranslation()
  const cloud = useMemo(() => isCloudEdition(), [])
  const [seats, setSeats] = useState(5)
  const [orgId, setOrgId] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const monthly = seats * SEAT_UNIT_AMOUNT_USD

  const startCheckout = async () => {
    setError(null)
    if (!orgId.trim()) {
      setError(t('marketing.pricing.errOrg'))
      return
    }
    const headers = await billingAuthHeaders()
    if (!headers.Authorization) {
      setError(t('marketing.pricing.errAuth'))
      return
    }
    setBusy(true)
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          organizationId: orgId.trim(),
          seats,
          customerEmail: email.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || t('marketing.pricing.errCheckout'))
      if (data.url) window.location.href = data.url as string
      else throw new Error(t('marketing.pricing.errNoUrl'))
    } catch (err) {
      setError(err instanceof Error ? err.message : t('marketing.pricing.errCheckout'))
      setBusy(false)
    }
  }

  return (
    <MarketingShell>
      <div className="mkt-page-intro">
        <div className="mkt-kicker">{t('marketing.pricing.eyebrow')}</div>
        <h1>{t('marketing.pricing.title')}</h1>
        <p>{t('marketing.pricing.sub', { price: SEAT_UNIT_AMOUNT_USD })}</p>
      </div>

      <main className="mkt-wrap" style={{ padding: '8px 24px 80px' }}>
        <div className="mkt-grid-2">
          <section className="mkt-card">
            <h3 style={{ fontSize: 22 }}>{t('marketing.pricing.ceTitle')}</h3>
            <p style={{ margin: '8px 0 16px', fontSize: 32, fontWeight: 800, color: 'var(--mkt-navy)' }}>
              $0<span style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-muted)' }}> {t('marketing.pricing.cePriceSuffix')}</span>
            </p>
            <ul className="mkt-list" style={{ marginBottom: 24 }}>
              <li>{t('marketing.pricing.ce1')}</li>
              <li>{t('marketing.pricing.ce2')}</li>
              <li>{t('marketing.pricing.ce3')}</li>
              <li>{t('marketing.pricing.ce4')}</li>
            </ul>
            <Link href="/community/" className="mkt-btn mkt-btn-ghost" style={{ padding: '10px 18px', fontSize: 14 }}>
              {t('marketing.pricing.ceCta')}
            </Link>
            <p style={{ marginTop: 12, fontSize: 13, color: 'var(--text-muted)' }}>
              <a
                href="https://github.com/demostacker/demostacker"
                target="_blank"
                rel="noopener noreferrer"
                className="mkt-text-link"
                style={{ fontSize: 13 }}
              >
                {t('marketing.pricing.ceGithub')}
              </a>
            </p>
          </section>

          <section className="mkt-card" style={{ border: '2px solid var(--primary)', boxShadow: '0 12px 40px rgba(250,122,5,0.12)' }}>
            <h3 style={{ fontSize: 22 }}>{t('marketing.pricing.cloudTitle')}</h3>
            <p style={{ margin: '8px 0 16px', fontSize: 32, fontWeight: 800, color: 'var(--mkt-navy)' }}>
              ${SEAT_UNIT_AMOUNT_USD}
              <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-muted)' }}>{t('marketing.pricing.cloudPriceSuffix')}</span>
            </p>
            <ul className="mkt-list" style={{ marginBottom: 20 }}>
              <li>{t('marketing.pricing.cloud1')}</li>
              <li>{t('marketing.pricing.cloud2')}</li>
              <li>{t('marketing.pricing.cloud3')}</li>
              <li>{t('marketing.pricing.cloud4')}</li>
            </ul>

            {cloud ? (
              <div style={{ display: 'grid', gap: 10 }}>
                <label style={{ fontSize: 13, fontWeight: 600 }}>
                  {t('marketing.pricing.seats')}
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={seats}
                    onChange={(e) => setSeats(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    style={{
                      display: 'block', width: '100%', marginTop: 4, padding: '8px 10px',
                      borderRadius: 8, border: '1px solid var(--border)', background: 'var(--input-bg)',
                      color: 'var(--text)', fontFamily: 'var(--font-sans)',
                    }}
                  />
                </label>
                <label style={{ fontSize: 13, fontWeight: 600 }}>
                  {t('marketing.pricing.orgId')}
                  <input
                    value={orgId}
                    onChange={(e) => setOrgId(e.target.value)}
                    placeholder={t('marketing.pricing.orgPlaceholder')}
                    style={{
                      display: 'block', width: '100%', marginTop: 4, padding: '8px 10px',
                      borderRadius: 8, border: '1px solid var(--border)', background: 'var(--input-bg)',
                      color: 'var(--text)', fontFamily: 'var(--font-sans)',
                    }}
                  />
                </label>
                <label style={{ fontSize: 13, fontWeight: 600 }}>
                  {t('marketing.pricing.email')}
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('marketing.pricing.emailPlaceholder')}
                    style={{
                      display: 'block', width: '100%', marginTop: 4, padding: '8px 10px',
                      borderRadius: 8, border: '1px solid var(--border)', background: 'var(--input-bg)',
                      color: 'var(--text)', fontFamily: 'var(--font-sans)',
                    }}
                  />
                </label>
                <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>
                  {t('marketing.pricing.estimate')}{' '}
                  <strong style={{ color: 'var(--mkt-navy)' }}>${monthly}{t('marketing.pricing.perMonth')}</strong>
                </p>
                {error && <p style={{ margin: 0, color: '#b91c1c', fontSize: 13 }}>{error}</p>}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void startCheckout()}
                  className="mkt-btn mkt-btn-primary"
                  style={{ padding: '12px 18px', fontSize: 14, borderRadius: 999, opacity: busy ? 0.7 : 1 }}
                >
                  {busy ? t('marketing.pricing.redirecting') : t('marketing.pricing.checkout')}
                </button>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {t('marketing.pricing.ceBuildNote')}
              </p>
            )}
          </section>
        </div>
      </main>
    </MarketingShell>
  )
}
