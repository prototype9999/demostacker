'use client'

import type { TFunction } from 'i18next'
import type { CollabShare } from '@/lib/studio/collab-service'
import type { LibraryAsset } from '@/lib/studio/types'
import { assetCoverUrl } from '@/lib/studio/types'
import { KIND_COLOR, KIND_LABEL, KindIcon, THUMB_PATTERN, formatDuration } from './asset-visuals'

// The person-to-person "shared with me" cards — extracted verbatim from the
// library page's shared tab. Renders standalone when the orgLibrary flag is
// off (today's whole tab), and as the "Shared with me directly" section under
// the Org Library when it's on.

interface Props {
  shared: CollabShare[]
  busyCopyId: string | null
  online: boolean
  t: TFunction
  formatDate: (iso: string) => string
  onPreview: (asset: LibraryAsset) => void
  onSaveAsset: (share: CollabShare) => void
  onCopyDemo: (demoId: string) => void
}

export default function SharedWithMeSection({
  shared,
  busyCopyId,
  online,
  t,
  formatDate,
  onPreview,
  onSaveAsset,
  onCopyDemo,
}: Props) {
  const sharedDemos = shared.filter((s) => s.target_kind === 'demo')
  const sharedAssets = shared.filter((s) => s.target_kind === 'library_asset' && s.asset_snapshot)

  if (sharedDemos.length === 0 && sharedAssets.length === 0) {
    return (
      <div className="rounded-xl p-10 text-center" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
        <p>{t('collab.noShared')}</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8">
      {sharedAssets.length > 0 && (
        <section>
          <h2 className="text-[11px] font-extrabold uppercase tracking-[0.1em] mb-3" style={{ color: 'var(--text-dim)' }}>
            {t('library.sharedAssetsSection')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {sharedAssets.map((s) => {
              const snap = s.asset_snapshot!
              const cover = assetCoverUrl(snap)
              return (
                <div key={s.id} className="rounded-xl overflow-hidden flex flex-col" style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}>
                  <button
                    onClick={() => onPreview(snap)}
                    className="relative block aspect-video overflow-hidden cursor-pointer"
                    style={{ background: cover ? 'var(--input-bg)' : THUMB_PATTERN }}
                    aria-label={t('library.preview')}
                  >
                    {cover && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cover} alt={snap.name} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                    )}
                    <span
                      className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-1 rounded-full"
                      style={{ background: 'var(--panel)', color: KIND_COLOR[snap.kind], boxShadow: 'var(--sh-sm)' }}
                    >
                      <KindIcon kind={snap.kind} />
                      {t(KIND_LABEL[snap.kind])}
                    </span>
                    {snap.kind === 'video' && snap.duration ? (
                      <span className="absolute bottom-2.5 right-2.5 text-[11px] font-bold text-white px-1.5 py-0.5 rounded" style={{ background: 'rgba(20,33,61,.78)', fontFamily: 'var(--font-mono)' }}>
                        {formatDuration(snap.duration)}
                      </span>
                    ) : null}
                  </button>
                  <div className="flex flex-col gap-1 p-4 flex-1">
                    <h3 className="font-semibold leading-snug truncate">{snap.name}</h3>
                    <div className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>{t('collab.sharedOn', { date: formatDate(s.created_at) })}</div>
                    {s.message && <p className="text-xs italic mt-1" style={{ color: 'var(--text-muted)' }}>&ldquo;{s.message}&rdquo;</p>}
                    <div className="flex items-center gap-2 mt-3 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
                      <button
                        onClick={() => onSaveAsset(s)}
                        disabled={busyCopyId === s.id || !online}
                        className="px-3 py-1.5 rounded-md text-xs font-semibold text-white disabled:opacity-50"
                        style={{ background: '#FA7A05' }}
                      >
                        {busyCopyId === s.id ? '…' : t('library.saveToLibrary')}
                      </button>
                      <button
                        onClick={() => onPreview(snap)}
                        className="px-3 py-1.5 rounded-md text-xs font-medium"
                        style={{ background: 'var(--bg)', color: '#FA7A05', border: '1px solid var(--border)' }}
                      >
                        {t('library.preview')}
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
      {sharedDemos.length > 0 && (
        <section>
          {sharedAssets.length > 0 && (
            <h2 className="text-[11px] font-extrabold uppercase tracking-[0.1em] mb-3" style={{ color: 'var(--text-dim)' }}>
              {t('library.sharedDemosSection')}
            </h2>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {sharedDemos.map((s) => (
              <div key={s.id} className="rounded-xl overflow-hidden flex flex-col" style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}>
                <div className="aspect-video flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #FA7A05 0%, #14213D 100%)' }}>
                  <span className="text-4xl font-bold text-white/90">{(s.title?.trim()?.[0] ?? '?').toUpperCase()}</span>
                </div>
                <div className="flex flex-col gap-1 p-4 flex-1">
                  <h3 className="font-semibold leading-snug truncate">{s.title}</h3>
                  <div className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>{t('collab.sharedOn', { date: formatDate(s.created_at) })}</div>
                  {s.message && <p className="text-xs italic mt-1" style={{ color: 'var(--text-muted)' }}>&ldquo;{s.message}&rdquo;</p>}
                  <div className="flex items-center gap-2 mt-3 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
                    <button
                      onClick={() => s.demo_id && onCopyDemo(s.demo_id)}
                      disabled={busyCopyId === s.demo_id}
                      className="px-3 py-1.5 rounded-md text-xs font-semibold text-white"
                      style={{ background: '#FA7A05' }}
                    >
                      {busyCopyId === s.demo_id ? '…' : t('collab.createCopy')}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
