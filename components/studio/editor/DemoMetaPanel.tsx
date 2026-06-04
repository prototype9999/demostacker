'use client'

import { useState, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { Demo } from '@/lib/studio/types'
import { shareUrl } from '@/lib/studio/demo-service'

// Right-panel controls for demo-level metadata: title, description, publish
// toggle, share link, and the save action.
export default function DemoMetaPanel({
  demo,
  saving,
  dirty,
  onChange,
  onSave,
}: {
  demo: Demo
  saving: boolean
  dirty: boolean
  onChange: (patch: Partial<Pick<Demo, 'title' | 'description' | 'status' | 'intro'>>) => void
  onSave: () => void
}) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const intro = demo.intro ?? null
  const introOn = !!intro?.enabled
  const updateIntro = (patch: Partial<NonNullable<Demo['intro']>>) =>
    onChange({ intro: { enabled: introOn, title: intro?.title, body: intro?.body, ...patch } })

  const copy = useCallback(() => {
    navigator.clipboard.writeText(shareUrl(demo.share_token))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }, [demo.share_token])

  const published = demo.status === 'published'

  return (
    <div className="flex flex-col gap-4">
      <div>
        <label className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
          {t('studio.demoTitle')}
        </label>
        <input
          value={demo.title}
          onChange={(e) => onChange({ title: e.target.value })}
          className="w-full mt-1 px-2 py-1.5 rounded-md text-sm"
          style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
        />
      </div>

      <div>
        <label className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
          {t('studio.description')}
        </label>
        <textarea
          value={demo.description ?? ''}
          onChange={(e) => onChange({ description: e.target.value })}
          rows={2}
          className="w-full mt-1 px-2 py-1.5 rounded-md text-sm resize-none"
          style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
        />
      </div>

      {/* Welcome card */}
      <div className="flex flex-col gap-2 p-2 rounded-lg" style={{ border: '1px solid var(--border)' }}>
        <button
          onClick={() => updateIntro({ enabled: !introOn })}
          className="flex items-center justify-between text-sm"
          style={{ color: 'var(--text)' }}
        >
          <span className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
            {t('studio.welcomeCard')}
          </span>
          <span className="w-9 h-5 rounded-full relative transition-colors" style={{ background: introOn ? '#6366F1' : 'var(--border)' }}>
            <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style={{ left: introOn ? '18px' : '2px' }} />
          </span>
        </button>
        {introOn && (
          <>
            <input
              value={intro?.title ?? ''}
              onChange={(e) => updateIntro({ title: e.target.value })}
              placeholder={t('studio.welcomeTitle')}
              className="w-full px-2 py-1.5 rounded-md text-sm"
              style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
            />
            <textarea
              value={intro?.body ?? ''}
              onChange={(e) => updateIntro({ body: e.target.value })}
              placeholder={t('studio.welcomeBody')}
              rows={3}
              className="w-full px-2 py-1.5 rounded-md text-sm resize-none"
              style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
            />
          </>
        )}
      </div>

      {/* Publish toggle */}
      <button
        onClick={() => onChange({ status: published ? 'draft' : 'published' })}
        className="flex items-center justify-between px-3 py-2 rounded-lg text-sm"
        style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
      >
        <span>{published ? t('studio.published') : t('studio.draft')}</span>
        <span
          className="w-9 h-5 rounded-full relative transition-colors"
          style={{ background: published ? '#16a34a' : 'var(--border)' }}
        >
          <span
            className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all"
            style={{ left: published ? '18px' : '2px' }}
          />
        </span>
      </button>

      {published && (
        <div className="flex flex-col gap-1">
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.shareLink')}</span>
          <div className="flex gap-2">
            <input
              readOnly
              value={shareUrl(demo.share_token)}
              className="flex-1 px-2 py-1.5 rounded-md text-xs"
              style={{ background: 'var(--bg)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
            />
            <button
              onClick={copy}
              className="px-3 rounded-md text-xs font-semibold text-white"
              style={{ background: '#6366F1' }}
            >
              {copied ? t('studio.copied') : t('studio.copy')}
            </button>
          </div>
        </div>
      )}

      <button
        onClick={onSave}
        disabled={saving || !dirty}
        className="mt-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
        style={{ background: '#6366F1' }}
      >
        {saving ? t('studio.saving') : dirty ? t('studio.save') : t('studio.saved')}
      </button>
    </div>
  )
}
