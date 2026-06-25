'use client'

import { useTranslation } from 'react-i18next'
import type { Organization } from '@/lib/org-types'
import type { OrgMemberFull } from '@/lib/studio/org-admin-service'
import { Bar, Card, CardHead, Kpi, SoonBadge } from './ui'

// USAGE tab — a few KPIs are REAL today (member counts + seat usage, derived from
// the roster and the org's seat_limit) so the org can start tracking adoption.
// Demos-delivered / engaged-time and the per-member table need org-scoped analytics
// that doesn't exist yet, so they render the design's layout marked (soon).

const PlayIcon = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg>
)
const UsersIcon = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M16 19v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="3" /></svg>
)
const ClockIcon = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
)
const SeatIcon = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 21V9" /></svg>
)

export default function UsageTab({
  members, organization,
}: { members: OrgMemberFull[]; organization: Organization | null }) {
  const { t } = useTranslation()

  const total = members.length
  const active = members.filter((m) => !m.disabled).length
  const seatLimit = organization?.seat_limit ?? 0
  const seatsValue = seatLimit > 0
    ? <>{total}<span style={{ fontSize: 18, color: 'var(--text-dim)' }}> / {seatLimit}</span></>
    : <>{total}</>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 16 }}>
        <Kpi icon={UsersIcon} label={t('orgManage.kpiMembers')} value={total} sub={t('orgManage.kpiMembersSub')} />
        <Kpi icon={UsersIcon} label={t('orgManage.kpiActive')} value={<>{active}<span style={{ fontSize: 18, color: 'var(--text-dim)' }}> / {total}</span></>} sub={t('orgManage.kpiActiveSub')} />
        <Kpi icon={SeatIcon} label={t('orgManage.kpiSeats')} value={seatsValue} sub={seatLimit > 0 ? t('orgManage.kpiSeatsSub') : t('orgManage.kpiSeatsUnlimited')} />
        <Kpi soon icon={PlayIcon} label={t('orgManage.kpiDemos')} value="—" />
      </div>

      <Card style={{ overflow: 'hidden' }}>
        <CardHead
          title={
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {t('orgManage.usageByMember')}<SoonBadge />
            </span>
          }
          desc={t('orgManage.usageByMemberDesc')}
        />
        {/* Layout preview only — no per-member analytics backend yet, so this is greyed. */}
        <div style={{ opacity: 0.55, pointerEvents: 'none' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '11px 24px', borderTop: '1px solid var(--border)', fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>
            <div style={{ flex: 1 }}>{t('orgManage.colMember')}</div>
            <div style={{ width: 90 }}>{t('orgManage.colDemos')}</div>
            <div style={{ width: 90 }}>{t('orgManage.colAvgTime')}</div>
            <div style={{ width: 200, display: 'flex', alignItems: 'center', gap: 6 }}>{t('orgManage.colEngagement')}{ClockIcon}</div>
          </div>
          {(members.length ? members : [{ id: 'a', full_name: 'Member', email: 'm@org.io', role: 'viewer' as const }]).slice(0, 4).map((m) => (
            <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '13px 24px', borderTop: '1px solid var(--border)' }}>
              <div style={{ flex: 1, fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>{m.full_name || m.email}</div>
              <div style={{ width: 90 }} className="mono">—</div>
              <div style={{ width: 90, color: 'var(--text-muted)' }} className="mono">—</div>
              <div style={{ width: 200, display: 'flex', alignItems: 'center', gap: 10 }}>
                <Bar pct={0} />
                <span style={{ color: 'var(--text-muted)', fontSize: 12, width: 34 }}>—</span>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
