'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { getDemo, updateDemo, errorMessage } from '@/lib/studio/demo-service'
import { getLiveCapture } from '@/lib/studio/live-service'
import type { Demo } from '@/lib/studio/types'
import LiveReplay from '@/components/studio/player/LiveReplay'

/**
 * Minimal studio surface for a Live Capture demo: preview the interactive replay,
 * publish it, and copy the shareable sandbox link. (Live captures are produced by
 * the extension; there is no element-level editing like Replica Mode yet.)
 */
export default function LiveCaptureEditor() {
  const { t } = useTranslation()
  const router = useRouter()
  const params = useSearchParams()
  const { canCreate, loading: orgLoading } = useOrg()
  const id = params.get('id')

  const [demo, setDemo] = useState<Demo | null>(null)
  const [hasCapture, setHasCapture] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!orgLoading && !canCreate) router.replace('/studio/content')
  }, [orgLoading, canCreate, router])

  useEffect(() => {
    if (!supabase || !id) {
      setLoading(false)
      return
    }
    Promise.all([getDemo(supabase, id), getLiveCapture(supabase, id)])
      .then(([d, cap]) => {
        if (d) {
          const { steps, ...meta } = d
          setDemo(meta)
        }
        setHasCapture(!!cap?.entry_url)
      })
      .finally(() => setLoading(false))
  }, [id])

  const publish = useCallback(async () => {
    if (!supabase || !demo) return
    setSaving(true)
    setError(null)
    try {
      await updateDemo(supabase, demo.id, { title: demo.title, status: 'published' })
      setDemo({ ...demo, status: 'published' })
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }, [demo])

  const shareUrl = demo?.share_token
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/d/?token=${demo.share_token}`
    : ''

  const copy = useCallback(() => {
    if (!shareUrl) return
    navigator.clipboard?.writeText(shareUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }, [shareUrl])

  if (loading) return <div className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</div>
  if (!demo) {
    return (
      <div className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>
        {t('studio.demoNotFound')}{' '}
        <button onClick={() => router.push('/studio/demos')} style={{ color: 'var(--primary)' }}>{t('studio.backToDemos')}</button>
      </div>
    )
  }

  return (
    <div className="cs-app flex flex-col h-full" style={{ color: 'var(--text)', background: 'var(--panel-2)' }}>
      <header className="flex items-center gap-3 px-4 shrink-0" style={{ height: 56, background: 'var(--panel)', borderBottom: '1px solid var(--border)' }}>
        <button onClick={() => router.push('/studio/demos')} className="text-sm font-bold" style={{ color: 'var(--text-muted)' }}>‹ {t('studio.navDemos')}</button>
        <input
          value={demo.title}
          onChange={(e) => setDemo({ ...demo, title: e.target.value })}
          className="font-bold text-sm bg-transparent outline-none"
          style={{ width: 240, padding: '7px 8px', borderRadius: 8, color: 'var(--text)' }}
        />
        <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--primary-ink)', background: 'var(--primary-soft)', padding: '3px 9px', borderRadius: 7 }}>
          {t('share.liveBeta')}
        </span>
        <div className="flex-1" />
        <a href={`/extension-auth/?id=${demo.id}`} className="btn btn-ghost btn-sm">{t('studio.rpRecapture')}</a>
        <button onClick={publish} disabled={saving} className="btn btn-primary btn-sm">
          {saving ? t('studio.saving') : demo.status === 'published' ? t('studio.published') : t('studio.publish')}
        </button>
      </header>

      {demo.status === 'published' && shareUrl && (
        <div className="flex items-center gap-2 px-4 py-2" style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)', fontSize: 12 }}>
          <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{t('studio.liveShareReady')}</span>
          <code className="truncate" style={{ flex: 1, color: 'var(--text)', fontSize: 11 }}>{shareUrl}</code>
          <button onClick={copy} className="btn btn-ghost btn-sm">{copied ? t('studio.linkCopied') : t('studio.copyLink')}</button>
        </div>
      )}

      <main className="flex-1 min-h-0 p-4">
        {hasCapture === false ? (
          <div className="h-full grid place-items-center text-center" style={{ color: 'var(--text-muted)' }}>
            <div>
              <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', marginBottom: 6 }}>{t('share.liveUnavailable')}</p>
              <a href={`/extension-auth/?id=${demo.id}`} className="btn btn-primary btn-sm">{t('studio.rpConnectExtension')}</a>
            </div>
          </div>
        ) : (
          <div className="h-full overflow-hidden" style={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--panel)' }}>
            <LiveReplay demoId={demo.id} debug />
          </div>
        )}
      </main>
      {error && <p className="px-4 pb-3" style={{ fontSize: 12, color: 'var(--rose)' }}>{error}</p>}
    </div>
  )
}
