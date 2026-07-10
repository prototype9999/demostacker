'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import { resendInvite, revokeShare, setShareNotify, shareLink } from '@/lib/studio/share-service'
import { getOverviewAnalytics, getShareDetail } from '@/lib/studio/analytics-service'
import type { AnalyticsRange, ShareAnalytics, ShareAnalyticsRow, ShareDetail } from '@/lib/studio/share-types'
import OverviewView from '@/components/studio/analytics/OverviewView'
import ShareDetailView from '@/components/studio/analytics/ShareDetailView'
import ViewerSessionView from '@/components/studio/analytics/ViewerSessionView'
import { Notice } from '@/components/studio/analytics/ui'

/**
 * Studio → Analytics. One route, three screens driven by the query string
 * (static export pattern shared with studio/content):
 *   /studio/analytics                        → overview
 *   /studio/analytics?share=<id>             → share detail
 *   /studio/analytics?share=<id>&viewer=<k>  → viewer session
 */
function AnalyticsInner() {
  const { t } = useTranslation()
  const { user, online } = useStudioAuth()
  const router = useRouter()
  const params = useSearchParams()
  const shareId = params.get('share')
  const viewerKey = params.get('viewer')

  const [range, setRange] = useState<AnalyticsRange>('7d')
  const [data, setData] = useState<ShareAnalytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [detail, setDetail] = useState<ShareDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [toast, setToast] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const flash = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 2400) }

  const goto = useCallback(
    (q: { share?: string; viewer?: string } | null) => {
      if (!q) {
        router.replace('/studio/analytics')
        return
      }
      const qs = new URLSearchParams()
      if (q.share) qs.set('share', q.share)
      if (q.viewer) qs.set('viewer', q.viewer)
      router.replace(`/studio/analytics?${qs.toString()}`)
    },
    [router],
  )

  const refresh = useCallback(() => {
    if (!supabase || !user) {
      setLoading(false)
      return
    }
    setLoading(true)
    getOverviewAnalytics(supabase, user, range)
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [user, range])

  useEffect(() => {
    if (!shareId) refresh()
  }, [refresh, shareId])

  const refreshDetail = useCallback(() => {
    if (!supabase || !user || !shareId) {
      setDetail(null)
      return
    }
    setDetailLoading(true)
    getShareDetail(supabase, user, shareId)
      .then(setDetail)
      .catch(() => setDetail(null))
      .finally(() => setDetailLoading(false))
  }, [user, shareId])

  useEffect(() => {
    if (shareId) refreshDetail()
    else setDetail(null)
  }, [shareId, refreshDetail])

  const nudge = useCallback(async (row: ShareAnalyticsRow) => {
    if (!supabase) return
    try {
      const sent = await resendInvite(supabase, row.share.id)
      flash(t('share.nudgeSent', { count: sent }))
    } catch {
      flash(t('share.actionFailed'))
    }
  }, [t])

  const bookCall = useCallback((row: ShareAnalyticsRow) => {
    const url = row.share.brand_snapshot?.booking_url
    if (url) window.open(url, '_blank', 'noopener')
  }, [])

  const copyLink = useCallback((row: ShareAnalyticsRow) => {
    navigator.clipboard.writeText(shareLink(row.share.slug || row.share.share_token))
    setCopiedId(row.share.id)
    setTimeout(() => setCopiedId(null), 1500)
  }, [])

  const revoke = useCallback(async (row: ShareAnalyticsRow) => {
    if (!supabase) return
    if (!confirm(t('share.confirmRevoke'))) return
    await revokeShare(supabase, row.share.id)
    refresh()
  }, [t, refresh])

  const toggleAlert = useCallback(async (id: string, on: boolean) => {
    if (!supabase) return
    // Optimistic flip in both the table row and the open detail.
    setData((prev) =>
      prev
        ? { ...prev, rows: prev.rows.map((r) => (r.share.id === id ? { ...r, notifyOnFirstOpen: on, share: { ...r.share, notify_on_first_open: on } } : r)) }
        : prev,
    )
    setDetail((prev) => (prev && prev.share.id === id ? { ...prev, share: { ...prev.share, notify_on_first_open: on } } : prev))
    try {
      await setShareNotify(supabase, id, on)
    } catch {
      flash(t('share.actionFailed'))
    }
  }, [t])

  const viewer = detail && viewerKey ? detail.viewers.find((v) => v.key === viewerKey) ?? null : null

  return (
    <div className="cs-app p-6 mx-auto" style={{ color: 'var(--text)', maxWidth: 1240 }}>
      {!online ? (
        <Notice>{t('studio.offlineNotice')}</Notice>
      ) : shareId ? (
        detailLoading && !detail ? (
          <p style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</p>
        ) : !detail ? (
          <Notice>{t('share.shareNotFound')}</Notice>
        ) : viewerKey ? (
          viewer ? (
            <ViewerSessionView
              key={viewer.key}
              detail={detail}
              viewer={viewer}
              visits={detail.visitsByViewer[viewer.key] ?? []}
              onBack={() => goto({ share: detail.share.id })}
            />
          ) : (
            <Notice>{t('share.viewerNotFound')}</Notice>
          )
        ) : (
          <ShareDetailView
            detail={detail}
            onBack={() => goto(null)}
            onOpenViewer={(key) => goto({ share: detail.share.id, viewer: key })}
            onToggleAlert={(on) => toggleAlert(detail.share.id, on)}
            onCopyLink={() => {
              navigator.clipboard.writeText(shareLink(detail.share.slug || detail.share.share_token))
              setCopiedId(detail.share.id)
              setTimeout(() => setCopiedId(null), 1500)
            }}
            copied={copiedId === detail.share.id}
            onExported={() => flash(t('share.csvExported'))}
          />
        )
      ) : loading ? (
        <p style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</p>
      ) : !data ? (
        <Notice>{t('share.noShares')}</Notice>
      ) : (
        <OverviewView
          data={data}
          range={range}
          onRangeChange={setRange}
          onOpenShare={(id) => goto({ share: id })}
          onNudge={nudge}
          onBookCall={bookCall}
          onCopyLink={copyLink}
          copiedId={copiedId}
          onRevoke={revoke}
          onToggleAlert={(row, on) => toggleAlert(row.share.id, on)}
          onExported={() => flash(t('share.csvExported'))}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg text-sm text-white shadow-lg" style={{ background: '#14213D', zIndex: 120 }}>
          {toast}
        </div>
      )}
    </div>
  )
}

export default function AnalyticsPage() {
  return (
    <Suspense fallback={null}>
      <AnalyticsInner />
    </Suspense>
  )
}
