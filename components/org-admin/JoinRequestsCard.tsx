'use client'

import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { decideJoinRequest, listJoinRequests, type PendingJoinRequest } from '@/lib/onboarding'
import { Card, CardHead } from './ui'

const InboxIcon = (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z" /></svg>
)

/**
 * Org Admin → Members: people from the company's email domain who asked to
 * join (Cloud self-serve). Hidden when there are none. Approving adds them
 * as Viewers, within the seat limit.
 */
export default function JoinRequestsCard({ onApproved, flash }: { onApproved: () => void; flash: (msg: string) => void }) {
  const { t } = useTranslation()
  const [requests, setRequests] = useState<PendingJoinRequest[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(() => {
    if (!supabase) return
    listJoinRequests(supabase).then(setRequests)
  }, [])
  useEffect(load, [load])

  const decide = async (r: PendingJoinRequest, approve: boolean) => {
    if (!supabase) return
    setBusyId(r.id)
    try {
      await decideJoinRequest(supabase, r.id, approve)
      setRequests((prev) => prev.filter((x) => x.id !== r.id))
      const who = r.full_name || r.email || ''
      flash(approve ? t('orgManage.joinRequests.approved', { name: who }) : t('orgManage.joinRequests.declined', { name: who }))
      if (approve) onApproved()
    } catch (err) {
      const msg = err instanceof Error ? err.message : ''
      flash(msg.includes('ORG_SEATS_FULL') ? t('orgManage.joinRequests.seatsFull') : t('orgManage.joinRequests.failed'))
      load()
    } finally {
      setBusyId(null)
    }
  }

  if (requests.length === 0) return null

  return (
    <Card style={{ overflow: 'hidden' }}>
      <CardHead
        icon={InboxIcon}
        title={
          <>
            {t('orgManage.joinRequests.title')}
            <span className="count-pill">{requests.length}</span>
          </>
        }
        desc={t('orgManage.joinRequests.desc')}
      />
      {requests.map((r) => (
        <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '13px 24px', borderTop: '1px solid var(--border)' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>{r.full_name || r.email}</div>
            {r.full_name && <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{r.email}</div>}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-dim)', width: 110 }}>{new Date(r.created_at).toLocaleDateString()}</div>
          <button type="button" className="btn btn-ghost btn-sm" disabled={busyId === r.id} onClick={() => decide(r, false)}>
            {t('orgManage.joinRequests.decline')}
          </button>
          <button type="button" className="btn btn-primary btn-sm" disabled={busyId === r.id} onClick={() => decide(r, true)}>
            {t('orgManage.joinRequests.approve')}
          </button>
        </div>
      ))}
    </Card>
  )
}
