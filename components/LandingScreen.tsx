'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { Trans, useTranslation } from 'react-i18next'
import { useViewMode } from '@/lib/view-mode-context'

const HEARTBEAT_DURATION = 2.4 // seconds per full cycle

/**
 * The booth attract screen. With no props it drives the internal booth
 * (Hub menu / Calculator routes); presentation-mode share links pass their
 * own CTA handlers to switch views in place, and `showRoi={false}` when the
 * share was published without the ROI Calculator.
 */
export default function LandingScreen({
  onExploreDemos,
  onCalculateRoi,
  showRoi = true,
}: {
  onExploreDemos?: () => void
  onCalculateRoi?: () => void
  showRoi?: boolean
} = {}) {
  const router = useRouter()
  const { t } = useTranslation()
  const { setViewMode } = useViewMode()

  function handleExploreDemos() {
    if (onExploreDemos) {
      onExploreDemos()
      return
    }
    setViewMode('menu')
    router.push('/hub')
  }

  function handleCalculateROI() {
    if (onCalculateRoi) {
      onCalculateRoi()
      return
    }
    setViewMode('menu')
    router.push('/calculator')
  }

  return (
    <div
      className="flex flex-col items-center justify-center w-full h-full select-none"
      style={{ background: 'linear-gradient(160deg, #f0f0f0 0%, #fafafa 60%, #f5f0eb 100%)' }}
    >
      <style>{`
        @keyframes beat-up {
          0%, 100% { transform: scale(1); }
          25%       { transform: scale(1.06); }
          50%       { transform: scale(1); }
        }
        @keyframes beat-down {
          0%, 100% { transform: scale(1); }
          25%       { transform: scale(0.94); }
          50%       { transform: scale(1); }
        }
        .btn-beat-up {
          animation: beat-up ${HEARTBEAT_DURATION}s ease-in-out infinite;
        }
        .btn-beat-down {
          animation: beat-down ${HEARTBEAT_DURATION}s ease-in-out infinite;
        }
        .btn-beat-up:hover,
        .btn-beat-down:hover {
          animation-play-state: paused;
        }
      `}</style>

      {/* Logo */}
      <div className="mb-14" style={{ filter: 'drop-shadow(0 8px 24px rgba(244,123,32,0.30))' }}>
        <LogoImage />
      </div>

      {/* Headline */}
      <h1
        className="text-center font-bold leading-tight mb-5"
        style={{ fontSize: 'clamp(3.2rem, 8vw, 7.2rem)', color: '#14213D', letterSpacing: '-0.03em' }}
      >
        {t('landing.headline')}
      </h1>

      {/* Subtitle */}
      <p
        className="text-center mb-16"
        style={{ fontSize: 'clamp(1.4rem, 2.8vw, 2.1rem)', color: '#5a6a7a', maxWidth: '960px', lineHeight: 1.5 }}
      >
        <Trans
          i18nKey="landing.tagline"
          components={{ pct: <span style={{ fontSize: '1.2em', color: '#F47B20' }} /> }}
        />
        <br />
        <span style={{ fontWeight: 600, color: '#14213D' }}>{t('landing.withMosaic')}</span>
        {' '}{t('landing.semanticLayer')}
      </p>

      {/* CTAs — alternating heartbeat: primary expands while secondary contracts */}
      <div className="flex items-center gap-8 flex-wrap justify-center">
        <button
          onClick={handleExploreDemos}
          className="btn-beat-up flex items-center gap-3 font-semibold rounded-xl focus:outline-none"
          style={{
            backgroundColor: '#F47B20',
            color: '#fff',
            padding: '1.25rem 3rem',
            fontSize: 'clamp(1.1rem, 2vw, 1.6rem)',
            boxShadow: '0 4px 20px rgba(244,123,32,0.35)',
            letterSpacing: '0.01em',
            transition: 'background-color 0.15s, box-shadow 0.15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#e06d18'; e.currentTarget.style.boxShadow = '0 6px 28px rgba(244,123,32,0.5)' }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#F47B20'; e.currentTarget.style.boxShadow = '0 4px 20px rgba(244,123,32,0.35)' }}
        >
          {t('landing.exploreDemos')}
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="5" y1="12" x2="19" y2="12"/>
            <polyline points="12 5 19 12 12 19"/>
          </svg>
        </button>

        {showRoi && (
        <button
          onClick={handleCalculateROI}
          className="btn-beat-down flex items-center gap-3 font-semibold rounded-xl focus:outline-none"
          style={{
            backgroundColor: 'transparent',
            color: '#14213D',
            border: '2.5px solid #14213D',
            padding: '1.25rem 3rem',
            fontSize: 'clamp(1.1rem, 2vw, 1.6rem)',
            letterSpacing: '0.01em',
            transition: 'background-color 0.15s, color 0.15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#14213D'; e.currentTarget.style.color = '#fff' }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = '#14213D' }}
        >
          {t('landing.calculateRoi')}
        </button>
        )}
      </div>
    </div>
  )
}

function LogoImage() {
  // Tries the high-res PNG; falls back to the SVG already in /public
  return (
    <Image
      src="/Strategy_Brand_Mark_Orange_HighRes.png"
      alt="Strategy"
      width={400}
      height={110}
      priority
      style={{ objectFit: 'contain', width: 'clamp(320px, 45vw, 660px)', height: 'auto' }}
      onError={(e) => {
        e.currentTarget.src = '/strategy-logo.svg'
      }}
    />
  )
}
