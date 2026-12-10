'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { SEAT_UNIT_AMOUNT_USD } from '@/lib/billing/constants'
import { isCloudEdition } from '@/lib/edition'
import { CLOUD_URL, GITHUB_REPO_URL, SALES_EMAIL } from '@/lib/marketing/site'
import { IconArrow, IconCheck, IconGithub, IconX } from '@/components/marketing/icons'

type Cell = boolean | string

// Comparison rows: [Community, Cloud, Enterprise]. Strings are i18n keys under
// marketing.pricing.compare.values.
const COMPARE: { key: string; cells: [Cell, Cell, Cell] }[] = [
  { key: 'studio', cells: [true, true, true] },
  { key: 'hubs', cells: [true, true, true] },
  { key: 'sharing', cells: [true, true, true] },
  { key: 'roi', cells: [true, true, true] },
  { key: 'offline', cells: [true, true, true] },
  { key: 'ai', cells: [false, true, true] },
  { key: 'hosting', cells: ['you', 'us', 'usOrYou'] },
  { key: 'updates', cells: ['manual', 'automatic', 'automatic'] },
  { key: 'billing', cells: ['none', 'card', 'invoice'] },
  { key: 'support', cells: ['community', 'email', 'priority'] },
]

const FAQ = ['trial', 'seat', 'change', 'switch', 'payment', 'cancel'] as const

export default function PricingPage() {
  const { t } = useTranslation()
  const p = (k: string, o?: Record<string, unknown>) => t(`marketing.pricing.${k}`, o)
  const cloud = useMemo(() => isCloudEdition(), [])
  const [seats, setSeats] = useState(5)
  const [status, setStatus] = useState<string | null>(null)

  // Stripe returns here with ?checkout=success|cancel (see /api/billing/checkout).
  useEffect(() => {
    setStatus(new URLSearchParams(window.location.search).get('checkout'))
  }, [])

  // A Cloud build runs checkout itself; a Community build hands off to the hosted product.
  const checkoutHref = `${cloud ? '' : CLOUD_URL}/checkout/?seats=${seats}`
  // Self-serve free trial (no card) → permanent Free plan afterwards.
  const freeHref = `${cloud ? '' : CLOUD_URL}/login/?mode=free`

  const tiers = [
    {
      key: 'community',
      price: '$0',
      unit: p('tiers.community.unit'),
      cta: (
        <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer" className="mkt-btn mkt-btn-ghost mkt-btn-block">
          <IconGithub /> {p('tiers.community.cta')}
        </a>
      ),
      foot: <Link href="/community/" className="mkt-text-link">{p('tiers.community.foot')} →</Link>,
    },
    {
      key: 'cloud',
      featured: true,
      price: `$${SEAT_UNIT_AMOUNT_USD}`,
      unit: p('tiers.cloud.unit'),
      cta: (
        <>
          <div className="mkt-seats">
            <div className="mkt-seats-row">
              <label htmlFor="mkt-seat-range">{p('seats.label')}</label>
              <b>{t('marketing.pricing.seats.count', { count: seats })}</b>
            </div>
            <input
              id="mkt-seat-range"
              type="range"
              min={1}
              max={100}
              value={seats}
              onChange={(e) => setSeats(Number(e.target.value))}
            />
            <div className="mkt-seats-total">
              {p('seats.estimate')} <b>${(seats * SEAT_UNIT_AMOUNT_USD).toLocaleString()}</b>{p('seats.perMonth')}
            </div>
          </div>
          <a href={checkoutHref} className="mkt-btn mkt-btn-primary mkt-btn-block">
            {p('tiers.cloud.cta')} <IconArrow size={18} />
          </a>
          <a href={freeHref} className="mkt-btn mkt-btn-ghost mkt-btn-block" style={{ marginTop: 10 }}>
            {p('free.cta')}
          </a>
        </>
      ),
      foot: <span>{p('tiers.cloud.foot')}</span>,
    },
    {
      key: 'enterprise',
      price: p('tiers.enterprise.price'),
      unit: '',
      cta: (
        <a href={`mailto:${SALES_EMAIL}?subject=DemoStacker%20Enterprise`} className="mkt-btn mkt-btn-ghost mkt-btn-block">
          {p('tiers.enterprise.cta')}
        </a>
      ),
      foot: <span>{p('tiers.enterprise.foot')}</span>,
    },
  ]

  const renderCell = (c: Cell) => {
    if (c === true) return <span className="yes" aria-label={p('compare.included')}><IconCheck size={18} /></span>
    if (c === false) return <span className="no" aria-label={p('compare.notIncluded')}><IconX size={16} /></span>
    return p(`compare.values.${c}`)
  }

  return (
    <>
      <section className="mkt-page-hero">
        <div className="mkt-hero-bg" />
        <div className="mkt-wrap" style={{ position: 'relative' }}>
          <span className="mkt-eyebrow mkt-rise">{p('eyebrow')}</span>
          <h1 className="mkt-h1 mkt-rise mkt-rise-1">{p('title')}</h1>
          <p className="mkt-lead mkt-rise mkt-rise-2">{p('lead')}</p>
        </div>
      </section>

      <section className="mkt-wrap" style={{ paddingBottom: 40 }}>
        {status === 'success' && <div className="mkt-banner" data-tone="success" role="status">{p('status.success')}</div>}
        {status === 'cancel' && <div className="mkt-banner" data-tone="info" role="status">{p('status.cancel')}</div>}

        <div className="mkt-grid-3" style={{ alignItems: 'stretch' }}>
          {tiers.map((tier) => (
            <div key={tier.key} className="mkt-card mkt-plan" data-featured={!!tier.featured}>
              {tier.featured && <span className="mkt-plan-badge">{p('popular')}</span>}
              <div className="mkt-plan-name">{p(`tiers.${tier.key}.name`)}</div>
              <div className="mkt-plan-price">
                <strong>{tier.price}</strong>
                {tier.unit && <span>{tier.unit}</span>}
              </div>
              <p className="mkt-plan-desc">{p(`tiers.${tier.key}.desc`)}</p>
              {tier.cta}
              <ul className="mkt-checks">
                {[1, 2, 3, 4, 5].map((n) => (
                  <li key={n}><IconCheck size={17} />{p(`tiers.${tier.key}.f${n}`)}</li>
                ))}
              </ul>
              <div className="mkt-plan-foot">{tier.foot}</div>
            </div>
          ))}
        </div>

        {/* Free plan: what a self-serve trial becomes if nobody upgrades. */}
        <div className="mkt-card" style={{ marginTop: 24, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 18 }}>
          <div style={{ flex: '1 1 320px' }}>
            <div className="mkt-plan-name">{p('free.title')}</div>
            <p className="mkt-body" style={{ margin: '6px 0 0' }}>{p('free.body')}</p>
          </div>
          <a href={freeHref} className="mkt-btn mkt-btn-primary">
            {p('free.cta')} <IconArrow size={18} />
          </a>
        </div>
      </section>

      <section className="mkt-section-tight">
        <div className="mkt-wrap">
          <div className="mkt-section-head" style={{ marginBottom: 36 }}>
            <h2 className="mkt-h2">{p('compare.title')}</h2>
          </div>
          <div className="mkt-table-wrap">
            <table className="mkt-table">
              <thead>
                <tr>
                  <th scope="col">{p('compare.feature')}</th>
                  <th scope="col">{p('tiers.community.name')}</th>
                  <th scope="col">{p('tiers.cloud.name')}</th>
                  <th scope="col">{p('tiers.enterprise.name')}</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((row) => (
                  <tr key={row.key}>
                    <td>{p(`compare.rows.${row.key}`)}</td>
                    {row.cells.map((c, i) => <td key={i}>{renderCell(c)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="mkt-section-tight">
        <div className="mkt-wrap-narrow">
          <div className="mkt-section-head" style={{ marginBottom: 36 }}>
            <h2 className="mkt-h2">{p('faq.title')}</h2>
          </div>
          <div className="mkt-faq">
            {FAQ.map((k) => (
              <details key={k}>
                <summary>{p(`faq.${k}.q`)}</summary>
                <p>{p(`faq.${k}.a`)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
