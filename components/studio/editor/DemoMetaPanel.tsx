'use client'

import { useState, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { Demo, DemoListItem, ExitCardCta } from '@/lib/studio/types'
import { shareUrl } from '@/lib/studio/demo-service'

// Right-panel controls for demo-level metadata: title, description, publish
// toggle, welcome/exit cards, share link, and the save action.
export default function DemoMetaPanel({
  demo,
  saving,
  dirty,
  otherDemos,
  onChange,
  onSave,
}: {
  demo: Demo
  saving: boolean
  dirty: boolean
  otherDemos: DemoListItem[]
  onChange: (patch: Partial<Pick<Demo, 'title' | 'description' | 'status' | 'intro' | 'outro' | 'tour'>>) => void
  onSave: () => void
}) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const intro = demo.intro ?? null
  const introOn = !!intro?.enabled
  const updateIntro = (patch: Partial<NonNullable<Demo['intro']>>) =>
    onChange({ intro: { enabled: introOn, title: intro?.title, body: intro?.body, ...patch } })

  const outro = demo.outro ?? null
  const outroOn = !!outro?.enabled
  const cta = outro?.cta ?? {}
  const ctaType = cta.type ?? 'url'
  const updateOutro = (patch: Partial<NonNullable<Demo['outro']>>) =>
    onChange({ outro: { enabled: outroOn, title: outro?.title, body: outro?.body, cta: outro?.cta, ...patch } })
  const updateCta = (patch: Partial<ExitCardCta>) => updateOutro({ cta: { ...cta, ...patch } })

  // Only published demos (other than this one) are valid link targets.
  const linkableDemos = otherDemos.filter((d) => d.id !== demo.id && d.status === 'published')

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

      {/* Exit card */}
      <div className="flex flex-col gap-2 p-2 rounded-lg" style={{ border: '1px solid var(--border)' }}>
        <button
          onClick={() => updateOutro({ enabled: !outroOn })}
          className="flex items-center justify-between text-sm"
          style={{ color: 'var(--text)' }}
        >
          <span className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
            {t('studio.exitCard')}
          </span>
          <span className="w-9 h-5 rounded-full relative transition-colors" style={{ background: outroOn ? '#6366F1' : 'var(--border)' }}>
            <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style={{ left: outroOn ? '18px' : '2px' }} />
          </span>
        </button>
        {outroOn && (
          <>
            <input
              value={outro?.title ?? ''}
              onChange={(e) => updateOutro({ title: e.target.value })}
              placeholder={t('studio.exitTitle')}
              className="w-full px-2 py-1.5 rounded-md text-sm"
              style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
            />
            <textarea
              value={outro?.body ?? ''}
              onChange={(e) => updateOutro({ body: e.target.value })}
              placeholder={t('studio.exitBody')}
              rows={3}
              className="w-full px-2 py-1.5 rounded-md text-sm resize-none"
              style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
            />

            {/* CTA */}
            <input
              value={cta.label ?? ''}
              onChange={(e) => updateCta({ label: e.target.value })}
              placeholder={t('studio.ctaLabel')}
              className="w-full px-2 py-1.5 rounded-md text-sm"
              style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
            />
            <div className="flex gap-1">
              {(['url', 'demo'] as const).map((typ) => (
                <button
                  key={typ}
                  onClick={() => updateCta({ type: typ })}
                  className="flex-1 px-2 py-1 rounded-md text-xs font-medium"
                  style={{
                    background: ctaType === typ ? '#6366F1' : 'var(--bg)',
                    color: ctaType === typ ? '#fff' : 'var(--text-muted)',
                    border: '1px solid var(--border)',
                  }}
                >
                  {typ === 'url' ? t('studio.ctaTypeUrl') : t('studio.ctaTypeDemo')}
                </button>
              ))}
            </div>
            {ctaType === 'url' ? (
              <input
                value={cta.url ?? ''}
                onChange={(e) => updateCta({ url: e.target.value, type: 'url' })}
                placeholder={t('studio.ctaUrl')}
                className="w-full px-2 py-1.5 rounded-md text-sm"
                style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
              />
            ) : linkableDemos.length > 0 ? (
              <select
                value={cta.demoToken ?? ''}
                onChange={(e) => updateCta({ demoToken: e.target.value || undefined, type: 'demo' })}
                className="w-full px-2 py-1.5 rounded-md text-sm"
                style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
              >
                <option value="">{t('studio.ctaPickDemo')}</option>
                {linkableDemos.map((d) => (
                  <option key={d.id} value={d.share_token}>{d.title}</option>
                ))}
              </select>
            ) : (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.publishToLink')}</p>
            )}
          </>
        )}
      </div>

      {/* Guided tour */}
      <div className="flex flex-col gap-1 p-2 rounded-lg" style={{ border: '1px solid var(--border)' }}>
        <button
          onClick={() => onChange({ tour: { enabled: !demo.tour?.enabled } })}
          className="flex items-center justify-between text-sm"
          style={{ color: 'var(--text)' }}
        >
          <span className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
            {t('studio.tour')}
          </span>
          <span className="w-9 h-5 rounded-full relative transition-colors" style={{ background: demo.tour?.enabled ? '#6366F1' : 'var(--border)' }}>
            <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style={{ left: demo.tour?.enabled ? '18px' : '2px' }} />
          </span>
        </button>
        {demo.tour?.enabled && demo.sections.length === 0 && (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.tourHint')}</p>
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
