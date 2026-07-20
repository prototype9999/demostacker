'use client'

import { useTranslation } from 'react-i18next'
import type { Demo } from '@/lib/studio/types'
import { ArrowGraphic } from '@/components/studio/player/ElementOverlay'

const FIELD_LABEL = { color: 'var(--text-dim)' } as const

/**
 * Live miniature of the published player, re-rendered straight from
 * `demo.style` on every patch: share-page surround, optional browser frame, a
 * fake screen carrying a beacon + callout card + arrow in the demo's colors,
 * and the chosen bottom navigation (buttons or progress bar). Purely
 * decorative — nothing inside is interactive. Shared by the Demo settings
 * Style tab and the Manage themes dialog.
 */
export default function StylePreview({ style }: { style: Demo['style'] }) {
  const { t } = useTranslation()
  const accent = style?.color ?? '#FA7A05'
  const beacon = style?.beaconStyle ?? 'pulse'
  const cardBg = style?.cardBg || '#14213D'
  const buttonBg = style?.buttonBg || accent
  const buttonText = style?.buttonText || '#fff'
  const framed = style?.frame === 'browser'
  const progress = style?.playerNav === 'progress'
  return (
    <div className="hidden md:flex flex-col gap-1.5 w-[280px] shrink-0 sticky top-0 self-start" aria-hidden data-style-preview>
      <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={FIELD_LABEL}>{t('studio.stylePreview')}</span>
      {/* Share-page surround */}
      <div className="rounded-xl p-3.5" style={{ background: style?.shareBg || 'var(--bg)', border: '1px solid var(--border)' }}>
        <div className="rounded-lg overflow-hidden" style={{ boxShadow: '0 6px 18px rgba(6,10,18,0.25)' }}>
          {/* Browser frame bar (traffic-light colors mirror BrowserFrame) */}
          {framed && (
            <div className="flex items-center gap-1 px-2" style={{ height: 14, background: '#E9EAEE' }}>
              {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => (
                <span key={c} className="rounded-full" style={{ width: 5, height: 5, background: c }} />
              ))}
            </div>
          )}
          {/* Fake app screen with a beacon, its callout card and an arrow */}
          <div className="relative" style={{ background: '#F4F5F7', height: 150 }}>
            <div className="absolute top-0 inset-x-0" style={{ height: 22, background: '#fff' }}>
              <span className="absolute rounded" style={{ left: 8, top: 7, width: 34, height: 8, background: '#DFE3E8' }} />
            </div>
            <span className="absolute rounded-md" style={{ left: 8, right: 8, top: 30, height: 18, background: '#fff' }} />
            <span className="absolute rounded-md" style={{ left: 8, right: 8, top: 54, height: 18, background: '#fff' }} />
            {/* Beacon dot in the selected style */}
            <span className="absolute grid place-items-center" style={{ left: 26, top: 92, width: 18, height: 18 }}>
              {beacon === 'pulse' && (
                <>
                  <span className="absolute inset-0 rounded-full" style={{ background: accent, animation: 'ds-preview-ping 1.8s ease-out infinite' }} />
                  <span className="rounded-full" style={{ width: 9, height: 9, background: accent, boxShadow: '0 0 0 2px rgba(255,255,255,0.9)' }} />
                </>
              )}
              {beacon === 'solid' && <span className="rounded-full" style={{ width: 11, height: 11, background: accent, boxShadow: '0 0 0 2px rgba(255,255,255,0.9)' }} />}
              {beacon === 'outline' && <span className="rounded-full" style={{ width: 11, height: 11, border: `2.5px solid ${accent}`, background: '#fff' }} />}
            </span>
            {/* Callout card */}
            <div className="absolute rounded-lg px-2.5 py-2" style={{ left: 52, top: 78, width: 120, background: cardBg, boxShadow: '0 4px 10px rgba(6,10,18,0.3)' }}>
              <div className="text-[9px] font-bold text-white leading-tight truncate">{t('studio.yourTitleHere')}</div>
              <span className="block rounded mt-1" style={{ width: '70%', height: 4, background: 'rgba(255,255,255,0.35)' }} />
              <span className="inline-block rounded px-1.5 py-0.5 mt-1.5 text-[8px] font-bold" style={{ background: buttonBg, color: buttonText }}>
                {t('studio.next')} ›
              </span>
            </div>
            {/* Arrow element in the accent color */}
            <div className="absolute" style={{ left: '72%', top: '52%', width: '20%', height: '30%' }}>
              <ArrowGraphic w={0.2} h={0.3} dir="ne" accent={accent} aspect={280 / 150} />
            </div>
          </div>
          {/* Bottom navigation in the chosen Player view */}
          <div className="flex items-center gap-1.5 px-2" style={{ height: 22, background: 'var(--panel)', borderTop: '1px solid var(--border)' }}>
            {progress ? (
              <>
                <div className="flex items-center gap-1 flex-1">
                  {[60, 0, 0, 0].map((fill, i) => (
                    <span key={i} className="flex-1 rounded-full overflow-hidden" style={{ height: 3, background: 'var(--border)' }}>
                      <span className="block h-full rounded-full" style={{ width: `${fill}%`, background: accent }} />
                    </span>
                  ))}
                </div>
                <span className="rounded grid place-items-center text-[7px] font-bold" style={{ width: 12, height: 12, background: 'var(--surface)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>‹</span>
                <span className="rounded grid place-items-center text-[7px] font-bold text-white" style={{ width: 12, height: 12, background: accent }}>›</span>
              </>
            ) : (
              <div className="flex items-center justify-center gap-1.5 flex-1">
                <span className="rounded px-1.5 py-0.5 text-[7px] font-semibold" style={{ background: 'var(--surface)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>‹ Prev</span>
                <span className="flex items-center gap-1">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className="rounded-full" style={{ width: 4, height: 4, background: i === 0 ? accent : 'var(--border)', transform: i === 0 ? 'scale(1.3)' : 'none' }} />
                  ))}
                </span>
                <span className="rounded px-1.5 py-0.5 text-[7px] font-bold text-white" style={{ background: accent }}>Next ›</span>
              </div>
            )}
          </div>
        </div>
      </div>
      <style jsx>{`
        @keyframes ds-preview-ping {
          0% { transform: scale(0.7); opacity: 0.45; }
          100% { transform: scale(2); opacity: 0; }
        }
      `}</style>
    </div>
  )
}
