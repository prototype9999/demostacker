'use client'

import { useTranslation } from 'react-i18next'
import type { Demo, DemoListItem, ExitCardCta } from '@/lib/studio/types'

// Right-panel controls for demo-level metadata: title, description, and the
// welcome / exit / guided-tour cards. Publish + share + save live in DemoPublishBar.
export default function DemoMetaPanel({
  demo,
  otherDemos,
  onChange,
}: {
  demo: Demo
  otherDemos: DemoListItem[]
  onChange: (patch: Partial<Pick<Demo, 'title' | 'description' | 'intro' | 'outro' | 'tour'>>) => void
}) {
  const { t } = useTranslation()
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
          <span className="w-9 h-5 rounded-full relative transition-colors" style={{ background: introOn ? '#FA7A05' : 'var(--border)' }}>
            <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style={{ left: introOn ? '18px' : '2px' }} />
          </span>
        </button>
        {introOn && (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.editOnCanvasHint')}</p>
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
          <span className="w-9 h-5 rounded-full relative transition-colors" style={{ background: outroOn ? '#FA7A05' : 'var(--border)' }}>
            <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style={{ left: outroOn ? '18px' : '2px' }} />
          </span>
        </button>
        {outroOn && (
          <>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.editOnCanvasHint')}</p>

            {/* CTA target (the button label is edited on the card) */}
            <div className="flex gap-1">
              {(['url', 'demo'] as const).map((typ) => (
                <button
                  key={typ}
                  onClick={() => updateCta({ type: typ })}
                  className="flex-1 px-2 py-1 rounded-md text-xs font-medium"
                  style={{
                    background: ctaType === typ ? '#FA7A05' : 'var(--bg)',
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
          <span className="w-9 h-5 rounded-full relative transition-colors" style={{ background: demo.tour?.enabled ? '#FA7A05' : 'var(--border)' }}>
            <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style={{ left: demo.tour?.enabled ? '18px' : '2px' }} />
          </span>
        </button>
        {demo.tour?.enabled && demo.sections.length === 0 && (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.tourHint')}</p>
        )}
      </div>

    </div>
  )
}
