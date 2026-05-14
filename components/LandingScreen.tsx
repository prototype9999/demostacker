'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useViewMode } from '@/lib/view-mode-context'

const HEARTBEAT_DURATION = 2.4 // seconds per full cycle

export default function LandingScreen() {
  const router = useRouter()
  const { setViewMode } = useViewMode()

  function handleExploreDemos() {
    setViewMode('menu')
    router.push('/hub')
  }

  function handleCalculateROI() {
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

      {/* Logo badge */}
      <div
        className="flex items-center justify-center rounded-2xl px-8 py-4 mb-10"
        style={{ backgroundColor: '#F47B20', boxShadow: '0 8px 32px rgba(244,123,32,0.25)' }}
      >
        <LogoImage />
      </div>

      {/* Headline */}
      <h1
        className="text-center font-bold leading-tight mb-4"
        style={{ fontSize: 'clamp(2.5rem, 6vw, 5rem)', color: '#14213D', letterSpacing: '-0.02em' }}
      >
        See What&apos;s Possible
      </h1>

      {/* Subtitle */}
      <p
        className="text-center mb-12"
        style={{ fontSize: 'clamp(1rem, 2vw, 1.4rem)', color: '#5a6a7a', maxWidth: '560px', lineHeight: 1.5 }}
      >
        Slash your Databricks &amp; Snowflake costs by 50%
        <br />
        <span style={{ fontWeight: 600, color: '#14213D' }}>with MOSAIC</span>
        {' '}· The Universal Semantic Layer
      </p>

      {/* CTAs — alternating heartbeat: primary expands while secondary contracts */}
      <div className="flex items-center gap-6 flex-wrap justify-center">
        <button
          onClick={handleExploreDemos}
          className="btn-beat-up flex items-center gap-2 font-semibold rounded-xl focus:outline-none"
          style={{
            backgroundColor: '#F47B20',
            color: '#fff',
            padding: '1rem 2.5rem',
            fontSize: 'clamp(1rem, 1.5vw, 1.2rem)',
            boxShadow: '0 4px 20px rgba(244,123,32,0.35)',
            letterSpacing: '0.01em',
            transition: 'background-color 0.15s, box-shadow 0.15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#e06d18'; e.currentTarget.style.boxShadow = '0 6px 28px rgba(244,123,32,0.5)' }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#F47B20'; e.currentTarget.style.boxShadow = '0 4px 20px rgba(244,123,32,0.35)' }}
        >
          Explore Demos
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="5" y1="12" x2="19" y2="12"/>
            <polyline points="12 5 19 12 12 19"/>
          </svg>
        </button>

        <button
          onClick={handleCalculateROI}
          className="btn-beat-down flex items-center gap-2 font-semibold rounded-xl focus:outline-none"
          style={{
            backgroundColor: 'transparent',
            color: '#14213D',
            border: '2px solid #14213D',
            padding: '1rem 2.5rem',
            fontSize: 'clamp(1rem, 1.5vw, 1.2rem)',
            letterSpacing: '0.01em',
            transition: 'background-color 0.15s, color 0.15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#14213D'; e.currentTarget.style.color = '#fff' }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = '#14213D' }}
        >
          Calculate Your ROI
        </button>
      </div>
    </div>
  )
}

function LogoImage() {
  return (
    <span className="flex items-center justify-center" style={{ minWidth: 160, minHeight: 44 }}>
      <Image
        src="/strategy-logo-white.png"
        alt="Strategy"
        width={220}
        height={60}
        priority
        style={{ objectFit: 'contain', height: '52px', width: 'auto' }}
        onError={(e) => {
          e.currentTarget.style.display = 'none'
          const sibling = e.currentTarget.parentElement?.querySelector('[data-logo-fallback]') as HTMLElement | null
          if (sibling) sibling.style.display = 'block'
        }}
      />
      <span
        data-logo-fallback=""
        style={{ display: 'none', color: '#fff', fontWeight: 700, fontSize: '1.8rem', letterSpacing: '-0.02em' }}
      >
        Strategy
      </span>
    </span>
  )
}
