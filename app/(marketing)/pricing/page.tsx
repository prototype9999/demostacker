'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useTranslation } from 'react-i18next'
import {
  SEAT_UNIT_AMOUNT_USD,
  SEAT_YEARLY_AMOUNT_USD,
  seatAmountForInterval,
  type BillingInterval,
} from '@/lib/billing/constants'
import { billingAuthHeaders } from '@/lib/billing/client-auth-header'
import { isCloudEdition } from '@/lib/edition'

const NAVY = '#162447'
const ORANGE = '#F47B20'
const TEXT = '#162447'
const MUTED = '#5B6880'

export default function PricingPage() {
  const { t } = useTranslation()
  const cloud = useMemo(() => isCloudEdition(), [])
  const [seats, setSeats] = useState(5)
  const [interval, setInterval] = useState<BillingInterval>('month')
  const [orgId, setOrgId] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const unit = seatAmountForInterval(interval)
  const total = seats * unit

  const startCheckout = async () => {
    setError(null)
    if (!orgId.trim()) {
      setError(t('pricing.errorOrgId'))
      return
    }
    const headers = await billingAuthHeaders()
    if (!headers.Authorization) {
      setError(t('pricing.errorSignIn'))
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
          interval,
          customerEmail: email.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || t('pricing.errorCheckout'))
      if (data.url) window.location.href = data.url as string
      else throw new Error(t('pricing.errorNoUrl'))
    } catch (err) {
      setError(err instanceof Error ? err.message : t('pricing.errorCheckout'))
      setBusy(false)
    }
  }

  return (
    <div style={{ background: '#fff', color: TEXT, fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh' }}>
      <nav style={{
        position: 'sticky', top: 0, zIndex: 50,
        background: 'rgba(255,255,255,0.92)',
        borderBottom: '1px solid rgba(22,36,71,0.08)',
        backdropFilter: 'blur(12px)',
      }}>
        <div style={{ maxWidth: 1120, margin: '0 auto', padding: '0 24px', height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}>
            <Image src="/demostacker_logo.png" alt="DemoStacker" width={200} height={48} priority style={{ height: 40, width: 'auto' }} />
          </Link>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <Link href="/#self-host" style={{ color: MUTED, fontSize: 14, textDecoration: 'none' }}>{t('pricing.navSelfHost')}</Link>
            <Link href="/login" style={{
              background: ORANGE, color: '#fff', fontWeight: 600, fontSize: 14,
              padding: '9px 22px', borderRadius: 999, textDecoration: 'none',
            }}>
              {t('pricing.navSignIn')}
            </Link>
          </div>
        </div>
      </nav>

      <main style={{ maxWidth: 880, margin: '0 auto', padding: '64px 24px 96px' }}>
        <p style={{ color: ORANGE, fontWeight: 700, fontSize: 13, letterSpacing: 0.06, textTransform: 'uppercase', marginBottom: 10 }}>
          {t('pricing.eyebrow')}
        </p>
        <h1 style={{ fontSize: 40, fontWeight: 800, color: NAVY, margin: '0 0 12px', letterSpacing: -0.5 }}>
          {t('pricing.headline')}
        </h1>
        <p style={{ color: MUTED, fontSize: 18, lineHeight: 1.5, marginBottom: 40, maxWidth: 640 }}>
          {t('pricing.lede', { monthly: SEAT_UNIT_AMOUNT_USD, yearly: SEAT_YEARLY_AMOUNT_USD })}
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
          <section style={{ border: '1px solid rgba(22,36,71,0.1)', borderRadius: 16, padding: 28 }}>
            <h2 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 800 }}>{t('pricing.communityTitle')}</h2>
            <p style={{ margin: '0 0 16px', fontSize: 32, fontWeight: 800 }}>
              $0<span style={{ fontSize: 16, fontWeight: 600, color: MUTED }}> {t('pricing.communityPriceSuffix')}</span>
            </p>
            <ul style={{ margin: '0 0 24px', paddingLeft: 18, color: MUTED, lineHeight: 1.7, fontSize: 14 }}>
              <li>{t('pricing.communityBullet1')}</li>
              <li>{t('pricing.communityBullet2')}</li>
              <li>{t('pricing.communityBullet3')}</li>
              <li>{t('pricing.communityBullet4')}</li>
            </ul>
            <a
              href="https://github.com/demostacker/demostacker"
              style={{
                display: 'inline-block', padding: '10px 18px', borderRadius: 999,
                border: `1.5px solid ${NAVY}`, color: NAVY, fontWeight: 700, fontSize: 14, textDecoration: 'none',
              }}
            >
              {t('pricing.communityCta')}
            </a>
            <p style={{ marginTop: 12, fontSize: 13, color: MUTED }}>
              {t('pricing.communityGuide')} <code style={{ fontSize: 12 }}>docs/self-hosting.md</code>
            </p>
          </section>

          <section style={{
            border: `2px solid ${ORANGE}`, borderRadius: 16, padding: 28,
            boxShadow: '0 12px 40px rgba(244,123,32,0.12)',
          }}>
            <h2 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 800 }}>{t('pricing.cloudTitle')}</h2>
            <p style={{ margin: '0 0 12px', fontSize: 32, fontWeight: 800 }}>
              ${unit}
              <span style={{ fontSize: 16, fontWeight: 600, color: MUTED }}>
                {interval === 'year' ? t('pricing.perSeatYear') : t('pricing.perSeatMonth')}
              </span>
            </p>

            <div
              role="group"
              aria-label={t('pricing.intervalLabel')}
              style={{
                display: 'inline-flex', gap: 4, padding: 4, marginBottom: 16,
                background: 'rgba(22,36,71,0.05)', borderRadius: 999,
              }}
            >
              {(['month', 'year'] as BillingInterval[]).map((opt) => {
                const active = interval === opt
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setInterval(opt)}
                    style={{
                      border: 'none',
                      borderRadius: 999,
                      padding: '8px 14px',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: active ? '#fff' : 'transparent',
                      color: active ? NAVY : MUTED,
                      boxShadow: active ? '0 1px 4px rgba(22,36,71,0.12)' : 'none',
                    }}
                  >
                    {opt === 'month' ? t('pricing.intervalMonth') : t('pricing.intervalYear')}
                  </button>
                )
              })}
            </div>

            <ul style={{ margin: '0 0 20px', paddingLeft: 18, color: MUTED, lineHeight: 1.7, fontSize: 14 }}>
              <li>{t('pricing.cloudBullet1')}</li>
              <li>{t('pricing.cloudBullet2')}</li>
              <li>{t('pricing.cloudBullet3')}</li>
              <li>{t('pricing.cloudBullet4')}</li>
            </ul>

            {cloud ? (
              <div style={{ display: 'grid', gap: 10 }}>
                <label style={{ fontSize: 13, fontWeight: 600 }}>
                  {t('pricing.seatsLabel')}
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={seats}
                    onChange={(e) => setSeats(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    style={{ display: 'block', width: '100%', marginTop: 4, padding: '8px 10px', borderRadius: 8, border: '1px solid #d1d5db' }}
                  />
                </label>
                <label style={{ fontSize: 13, fontWeight: 600 }}>
                  {t('pricing.orgIdLabel')}
                  <input
                    value={orgId}
                    onChange={(e) => setOrgId(e.target.value)}
                    placeholder={t('pricing.orgIdPlaceholder')}
                    style={{ display: 'block', width: '100%', marginTop: 4, padding: '8px 10px', borderRadius: 8, border: '1px solid #d1d5db' }}
                  />
                </label>
                <label style={{ fontSize: 13, fontWeight: 600 }}>
                  {t('pricing.emailLabel')}
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('pricing.emailPlaceholder')}
                    style={{ display: 'block', width: '100%', marginTop: 4, padding: '8px 10px', borderRadius: 8, border: '1px solid #d1d5db' }}
                  />
                </label>
                <p style={{ margin: 0, fontSize: 14, color: MUTED }}>
                  {interval === 'year'
                    ? t('pricing.estimateYear', { amount: total })
                    : t('pricing.estimateMonth', { amount: total })}
                </p>
                {error && <p style={{ margin: 0, color: '#b91c1c', fontSize: 13 }}>{error}</p>}
                <button
                  type="button"
                  disabled={busy}
                  onClick={startCheckout}
                  style={{
                    background: ORANGE, color: '#fff', fontWeight: 700, fontSize: 14,
                    padding: '12px 18px', borderRadius: 999, border: 'none', cursor: 'pointer',
                    opacity: busy ? 0.7 : 1,
                  }}
                >
                  {busy ? t('pricing.checkoutBusy') : t('pricing.checkoutCta')}
                </button>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: 14, color: MUTED, lineHeight: 1.5 }}>
                {t('pricing.communityEditionNote')}{' '}
                <code style={{ fontSize: 12 }}>NEXT_PUBLIC_DEMOSTACKER_EDITION=cloud</code>
                {t('pricing.communityEditionNoteTail')}
              </p>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
