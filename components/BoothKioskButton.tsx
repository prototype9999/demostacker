'use client'

import { useCallback, useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Booth kiosk toggle for the Booth View: hides the app chrome (Banner +
 * SubNav via the html.booth-kiosk class) and goes browser-fullscreen so a
 * booth display shows only the content. Esc / leaving fullscreen restores
 * the chrome. Rendered on both hub views — the landing (attract) screen and
 * the menu player.
 */
export default function BoothKioskButton({ className, style }: { className?: string; style?: CSSProperties }) {
  const { t } = useTranslation()
  const [kiosk, setKiosk] = useState(false)

  const toggleKiosk = useCallback(async () => {
    if (kiosk) {
      document.documentElement.classList.remove('booth-kiosk')
      setKiosk(false)
      if (document.fullscreenElement) {
        try { await document.exitFullscreen() } catch {}
      }
    } else {
      document.documentElement.classList.add('booth-kiosk')
      setKiosk(true)
      try { await document.documentElement.requestFullscreen() } catch {}
    }
  }, [kiosk])

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        document.documentElement.classList.remove('booth-kiosk')
        setKiosk(false)
      }
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      document.documentElement.classList.remove('booth-kiosk')
    }
  }, [])

  return (
    <button
      onClick={toggleKiosk}
      title={kiosk ? t('hub.exitBoothFullscreen') : t('hub.boothFullscreen')}
      aria-label={kiosk ? t('hub.exitBoothFullscreen') : t('hub.boothFullscreen')}
      className={`booth-kiosk-btn flex items-center justify-center rounded-lg transition-opacity focus:outline-none ${className ?? ''}`}
      style={{
        width: 36,
        height: 36,
        background: 'rgba(20,33,61,0.55)',
        color: 'rgba(255,255,255,0.85)',
        opacity: kiosk ? 0.35 : 0.85,
        ...style,
      }}
      onMouseEnter={(e) => { e.currentTarget.style.opacity = '1' }}
      onMouseLeave={(e) => { e.currentTarget.style.opacity = kiosk ? '0.35' : '0.85' }}
    >
      {kiosk ? (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="4 14 10 14 10 20" /><polyline points="20 10 14 10 14 4" />
          <line x1="10" y1="14" x2="3" y2="21" /><line x1="21" y1="3" x2="14" y2="10" />
        </svg>
      ) : (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 3 21 3 21 9" /><polyline points="9 21 3 21 3 15" />
          <line x1="21" y1="3" x2="14" y2="10" /><line x1="3" y1="21" x2="10" y2="14" />
        </svg>
      )}
    </button>
  )
}
