'use client'

import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import type { HubItem } from '@/lib/studio/hub-types'
import ContentViewer from '@/components/ContentViewer'
import { HubIcons as I } from './hub-icons'

/**
 * True when the item can't be shown in the inline overlay and must open in a
 * new tab regardless of the hub's open-mode. Only arbitrary external links
 * qualify — demos and embeds render inline via ContentViewer's embed iframe.
 */
export function opensExternally(item: HubItem): boolean {
  return item.source === 'external'
}

/**
 * Centered media overlay for collection items (video / image / pdf / slides)
 * over a full-screen dimmer, reusing the booth's ContentViewer so every
 * format renders the same.
 */
export default function ItemOverlay({
  item,
  onClose,
  onProgress,
}: {
  item: HubItem
  onClose: () => void
  /** Video playback progress as a 0..1 fraction (share analytics). */
  onProgress?: (fraction: number) => void
}) {
  const { t } = useTranslation()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="hub-app"
      style={{ position: 'fixed', inset: 0, zIndex: 140, background: 'rgba(6,10,18,0.82)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
      onClick={onClose}
    >
      {/* ~70% of the viewport, but never smaller than a usable stage on phones. */}
      <div style={{ display: 'flex', flexDirection: 'column', width: '70vw', maxWidth: 1200, minWidth: 'min(92vw, 640px)', height: '70vh', minHeight: 'min(80vh, 480px)', maxHeight: '100%' }}>
        <div className="fx ac gap12" style={{ paddingBottom: 12 }}>
          <span style={{ color: '#fff', fontWeight: 800, fontSize: 15, letterSpacing: '-0.01em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
          <div className="f1" />
          <button
            aria-label={t('contentHub.player.closeItem')}
            onClick={onClose}
            style={{ display: 'grid', placeItems: 'center', width: 36, height: 36, border: '1px solid rgba(255,255,255,0.3)', background: 'rgba(255,255,255,0.08)', borderRadius: 10, color: '#fff', cursor: 'pointer' }}
          >
            {I.close()}
          </button>
        </div>
        <div
          style={{ position: 'relative', flex: 1, minHeight: 0, borderRadius: 14, overflow: 'hidden', background: '#000' }}
          onClick={(e) => e.stopPropagation()}
        >
          <ContentViewer item={item} playing loop={false} onPause={() => {}} onPlay={() => {}} onEnded={() => {}} onProgress={onProgress} />
        </div>
      </div>
    </div>
  )
}
