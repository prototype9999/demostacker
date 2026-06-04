'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import { listDemos, deleteDemo, shareUrl } from '@/lib/studio/demo-service'
import type { Demo } from '@/lib/studio/types'

export default function MyDemosPage() {
  const { t } = useTranslation()
  const router = useRouter()
  const { user, online } = useStudioAuth()
  const [demos, setDemos] = useState<Demo[]>([])
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState<string | null>(null)

  const refresh = useCallback(() => {
    if (!supabase || !user) {
      setLoading(false)
      return
    }
    listDemos(supabase, user)
      .then(setDemos)
      .catch(() => setDemos([]))
      .finally(() => setLoading(false))
  }, [user])

  useEffect(refresh, [refresh])

  const remove = useCallback(
    async (id: string) => {
      if (!supabase) return
      if (!confirm('Delete this demo? This cannot be undone.')) return
      await deleteDemo(supabase, id)
      refresh()
    },
    [refresh],
  )

  const copyShare = useCallback((token: string) => {
    navigator.clipboard.writeText(shareUrl(token))
    setCopied(token)
    setTimeout(() => setCopied(null), 1500)
  }, [])

  return (
    <div className="p-6 max-w-5xl mx-auto" style={{ color: 'var(--text)' }}>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">{t('studio.myDemos')}</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            {t('studio.myDemosDesc')}
          </p>
        </div>
        <button
          onClick={() => router.push('/studio/record')}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
          style={{ background: '#6366F1' }}
        >
          {t('studio.newDemo')}
        </button>
      </div>

      {!online && (
        <div
          className="mb-6 p-4 rounded-lg text-sm"
          style={{ background: 'rgba(244,123,32,0.08)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
        >
          {t('studio.offlineNotice')}
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</p>
      ) : demos.length === 0 ? (
        <div
          className="rounded-xl p-10 text-center"
          style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}
        >
          <p className="mb-4">{t('studio.noDemos')}</p>
          <button
            onClick={() => router.push('/studio/record')}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ background: '#6366F1' }}
          >
            {t('studio.recordFirst')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {demos.map((d) => (
            <div
              key={d.id}
              className="rounded-xl p-4 flex flex-col gap-3"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold leading-snug">{d.title}</h3>
                <span
                  className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0"
                  style={{
                    background: d.status === 'published' ? 'rgba(34,197,94,0.15)' : 'var(--bg)',
                    color: d.status === 'published' ? '#16a34a' : 'var(--text-muted)',
                  }}
                >
                  {d.status}
                </span>
              </div>

              {d.description && (
                <p className="text-xs line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                  {d.description}
                </p>
              )}

              <div className="flex items-center gap-2 mt-auto pt-2">
                <Link
                  href={`/studio/edit?id=${d.id}`}
                  className="px-3 py-1.5 rounded-md text-xs font-medium"
                  style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
                >
                  {t('studio.edit')}
                </Link>
                {d.status === 'published' && (
                  <button
                    onClick={() => copyShare(d.share_token)}
                    className="px-3 py-1.5 rounded-md text-xs font-medium"
                    style={{ background: 'var(--bg)', color: '#6366F1', border: '1px solid var(--border)' }}
                  >
                    {copied === d.share_token ? t('studio.copied') : t('studio.copyLink')}
                  </button>
                )}
                <button
                  onClick={() => remove(d.id)}
                  className="ml-auto px-2 py-1.5 rounded-md text-xs"
                  style={{ color: '#dc2626' }}
                  title={t('studio.delete')}
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
