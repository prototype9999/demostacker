'use client'

import { useState, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { Demo } from '@/lib/studio/types'
import { shareUrl } from '@/lib/studio/demo-service'

// Bottom-of-inspector bar: publish toggle, share link, and the save action.
export default function DemoPublishBar({
  demo,
  saving,
  dirty,
  onChange,
  onSave,
}: {
  demo: Demo
  saving: boolean
  dirty: boolean
  onChange: (patch: Partial<Pick<Demo, 'status'>>) => void
  /** Optional: when omitted, the save button is hidden (e.g. Video Mix saves from
   *  its top bar and only uses this bar for the publish toggle + share link). */
  onSave?: () => void
}) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const published = demo.status === 'published'

  const copy = useCallback(() => {
    navigator.clipboard.writeText(shareUrl(demo.share_token))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }, [demo.share_token])

  return (
    <div className="flex flex-col gap-3">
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
              className="flex-1 min-w-0 px-2 py-1.5 rounded-md text-xs"
              style={{ background: 'var(--bg)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
            />
            <button
              onClick={copy}
              className="px-3 rounded-md text-xs font-semibold text-white shrink-0"
              style={{ background: '#FA7A05' }}
            >
              {copied ? t('studio.copied') : t('studio.copy')}
            </button>
          </div>
        </div>
      )}

      {onSave && (
        <button
          onClick={onSave}
          disabled={saving || !dirty}
          className="px-4 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
          style={{ background: '#FA7A05' }}
        >
          {saving ? t('studio.saving') : dirty ? t('studio.save') : t('studio.saved')}
        </button>
      )}
    </div>
  )
}
