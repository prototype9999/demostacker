'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { SEAT_UNIT_AMOUNT_USD } from '@/lib/billing/constants'
import { billingAuthHeaders } from '@/lib/billing/client-auth-header'
import { isCloudEdition } from '@/lib/edition'

const NAVY = '#162447'
const ORANGE = '#F47B20'
const TEXT = '#162447'
const MUTED = '#5B6880'

export default function PricingPage() {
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
      setError('Enter your organization id (from Org Admin).')
      return
    }
    const headers = await billingAuthHeaders()
    if (!headers.Authorization) {
      setError('Sign in as an org admin before starting checkout.')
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
      if (!res.ok) throw new Error(data.error || 'Checkout failed')
      if (data.url) window.location.href = data.url as string
      else throw new Error('No checkout URL returned')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed')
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
            <Link href="/#self-host" style={{ color: MUTED, fontSize: 14, textDecoration: 'none' }}>Self-host</Link>
            <Link href="/login" style={{
              background: ORANGE, color: '#fff', fontWeight: 600, fontSize: 14,
              padding: '9px 22px', borderRadius: 999, textDecoration: 'none',
            }}>
              Sign In
            </Link>
          </div>
        </div>
      </nav>

      <main style={{ maxWidth: 880, margin: '0 auto', padding: '64px 24px 96px' }}>
        <p style={{ color: ORANGE, fontWeight: 700, fontSize: 13, letterSpacing: 0.06, textTransform: 'uppercase', marginBottom: 10 }}>
          Pricing
        </p>
        <h1 style={{ fontSize: 40, fontWeight: 800, color: NAVY, margin: '0 0 12px', letterSpacing: -0.5 }}>
          Cloud or Community — your choice
        </h1>
        <p style={{ color: MUTED, fontSize: 18, lineHeight: 1.5, marginBottom: 40, maxWidth: 640 }}>
          Fork and self-host Community Edition for free. Or let us run DemoStacker for you
          at ${SEAT_UNIT_AMOUNT_USD}/seat/month — including Cloud-only features like AI Assist.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
          <section style={{ border: '1px solid rgba(22,36,71,0.1)', borderRadius: 16, padding: 28 }}>
            <h2 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 800 }}>Community</h2>
            <p style={{ margin: '0 0 16px', fontSize: 32, fontWeight: 800 }}>
              $0<span style={{ fontSize: 16, fontWeight: 600, color: MUTED }}> software</span>
            </p>
            <ul style={{ margin: '0 0 24px', paddingLeft: 18, color: MUTED, lineHeight: 1.7, fontSize: 14 }}>
              <li>Apache-2.0 source — fork and modify</li>
              <li>Full core studio, hubs, sharing, ROI calculator</li>
              <li>You run Supabase / hosting yourself</li>
              <li>No AI Assist plugin</li>
            </ul>
            <a
              href="https://github.com/demostacker/demostacker"
              style={{
                display: 'inline-block', padding: '10px 18px', borderRadius: 999,
                border: `1.5px solid ${NAVY}`, color: NAVY, fontWeight: 700, fontSize: 14, textDecoration: 'none',
              }}
            >
              View on GitHub
            </a>
            <p style={{ marginTop: 12, fontSize: 13, color: MUTED }}>
              Setup guide: see <code style={{ fontSize: 12 }}>docs/self-hosting.md</code> in the repo.
            </p>
          </section>

          <section style={{
            border: `2px solid ${ORANGE}`, borderRadius: 16, padding: 28,
            boxShadow: '0 12px 40px rgba(244,123,32,0.12)',
          }}>
            <h2 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 800 }}>Cloud</h2>
            <p style={{ margin: '0 0 16px', fontSize: 32, fontWeight: 800 }}>
              ${SEAT_UNIT_AMOUNT_USD}<span style={{ fontSize: 16, fontWeight: 600, color: MUTED }}>/seat/mo</span>
            </p>
            <ul style={{ margin: '0 0 20px', paddingLeft: 18, color: MUTED, lineHeight: 1.7, fontSize: 14 }}>
              <li>We host, update, and operate DemoStacker</li>
              <li>Seat-based billing synced to your org limit</li>
              <li>Cloud-only AI Assist and future paid modules</li>
              <li>Stripe Customer Portal for seat changes</li>
            </ul>

            {cloud ? (
              <div style={{ display: 'grid', gap: 10 }}>
                <label style={{ fontSize: 13, fontWeight: 600 }}>
                  Seats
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
                  Organization ID
                  <input
                    value={orgId}
                    onChange={(e) => setOrgId(e.target.value)}
                    placeholder="uuid from Org Admin"
                    style={{ display: 'block', width: '100%', marginTop: 4, padding: '8px 10px', borderRadius: 8, border: '1px solid #d1d5db' }}
                  />
                </label>
                <label style={{ fontSize: 13, fontWeight: 600 }}>
                  Billing email
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    style={{ display: 'block', width: '100%', marginTop: 4, padding: '8px 10px', borderRadius: 8, border: '1px solid #d1d5db' }}
                  />
                </label>
                <p style={{ margin: 0, fontSize: 14, color: MUTED }}>
                  Estimated <strong style={{ color: NAVY }}>${monthly}/mo</strong>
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
                  {busy ? 'Redirecting…' : 'Start Cloud checkout'}
                </button>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: 14, color: MUTED, lineHeight: 1.5 }}>
                You are viewing Community Edition. Deploy with{' '}
                <code style={{ fontSize: 12 }}>NEXT_PUBLIC_DEMOSTACKER_EDITION=cloud</code> and Stripe
                keys to enable checkout, or visit the hosted Cloud product when live.
              </p>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
