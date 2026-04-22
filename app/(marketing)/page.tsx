import Image from 'next/image'
import Link from 'next/link'

const ACCENT = '#6366F1'
const BG = '#060A12'
const TEXT = '#E5E5E5'
const MUTED = 'rgba(229,229,229,0.55)'
const CARD_BG = 'rgba(255,255,255,0.04)'
const CARD_BORDER = 'rgba(255,255,255,0.10)'
const NAV_BG = 'rgba(6,10,18,0.85)'

function IconHub() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={ACCENT} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>
      <rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>
    </svg>
  )
}

function IconAnnotate() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={ACCENT} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/>
    </svg>
  )
}

function IconCalc() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={ACCENT} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/>
      <line x1="6" y1="20" x2="6" y2="14"/>
    </svg>
  )
}

const features = [
  {
    Icon: IconHub,
    title: 'Curated Demo Hub',
    body: 'Organize all your demo content by event and topic. Switch between tile grid and sidebar navigation — find the right asset in seconds, never fumble during a live call.',
  },
  {
    Icon: IconAnnotate,
    title: 'Live Annotation',
    body: 'Draw arrows, circles, and notes directly on paused content in real time. Make complex points stick, then clear the canvas with a single click.',
  },
  {
    Icon: IconCalc,
    title: 'ROI Calculator',
    body: 'Walk prospects through an interactive savings model on the spot. Export a branded PDF to leave behind and keep your deal moving forward.',
  },
]

const steps = [
  {
    n: '01',
    title: 'Configure',
    body: 'Upload your demo videos, PDFs, and slides. Group them by topic for each customer segment.',
  },
  {
    n: '02',
    title: 'Present',
    body: 'Navigate your curated content, annotate key moments, and adapt your story live.',
  },
  {
    n: '03',
    title: 'Convert',
    body: 'Calculate ROI on the spot. Deliver a personalized PDF summary and accelerate the deal.',
  },
]

export default function LandingPage() {
  return (
    <div style={{ background: BG, color: TEXT, fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh' }}>

      {/* ── Nav ── */}
      <nav style={{
        position: 'sticky', top: 0, zIndex: 50,
        background: NAV_BG,
        borderBottom: `1px solid ${CARD_BORDER}`,
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}>
        <div style={{ maxWidth: 1120, margin: '0 auto', padding: '0 24px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Image src="/strategy-logo.svg" alt="Strategy" width={32} height={32} priority />
            <span style={{ fontWeight: 700, fontSize: 17, letterSpacing: '-0.3px' }}>DemoStacker</span>
          </div>
          <Link href="/login" style={{
            background: ACCENT, color: '#fff', fontWeight: 600, fontSize: 14,
            padding: '8px 20px', borderRadius: 999, textDecoration: 'none',
            transition: 'opacity 0.15s',
          }}>
            Sign In
          </Link>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section style={{ position: 'relative', overflow: 'hidden', padding: '100px 24px 96px' }}>
        {/* Radial glow */}
        <div style={{
          position: 'absolute', top: '10%', left: '50%', transform: 'translateX(-50%)',
          width: 700, height: 500, pointerEvents: 'none',
          background: 'radial-gradient(ellipse at center, rgba(99,102,241,0.18) 0%, transparent 70%)',
        }} />
        {/* Dot grid */}
        <div style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
        }} />

        <div style={{ position: 'relative', maxWidth: 780, margin: '0 auto', textAlign: 'center' }}>
          <div style={{
            display: 'inline-block', fontSize: 11, fontWeight: 700, letterSpacing: '0.12em',
            color: ACCENT, textTransform: 'uppercase', marginBottom: 20,
            padding: '4px 14px', borderRadius: 999,
            border: `1px solid rgba(99,102,241,0.35)`,
            background: 'rgba(99,102,241,0.08)',
          }}>
            For Sales Teams
          </div>

          <h1 style={{
            fontSize: 'clamp(42px, 6vw, 72px)', fontWeight: 800,
            lineHeight: 1.08, letterSpacing: '-1.5px',
            color: '#ffffff', margin: '0 0 24px',
          }}>
            Demo smarter.<br />Close faster.
          </h1>

          <p style={{ fontSize: 18, lineHeight: 1.7, color: MUTED, maxWidth: 560, margin: '0 auto 40px' }}>
            DemoStacker organizes your demo content, lets you annotate live, and calculates ROI on the spot — so every customer conversation lands.
          </p>

          <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link href="/login" style={{
              background: ACCENT, color: '#fff', fontWeight: 600, fontSize: 15,
              padding: '13px 28px', borderRadius: 12, textDecoration: 'none',
              display: 'inline-flex', alignItems: 'center', gap: 6,
            }}>
              Sign In <span>→</span>
            </Link>
            <a href="#features" style={{
              background: 'transparent', color: TEXT, fontWeight: 600, fontSize: 15,
              padding: '13px 28px', borderRadius: 12, textDecoration: 'none',
              border: `1px solid ${CARD_BORDER}`,
              display: 'inline-flex', alignItems: 'center', gap: 6,
            }}>
              See how it works <span style={{ fontSize: 13 }}>↓</span>
            </a>
          </div>
        </div>
      </section>

      {/* ── Features ── */}
      <section id="features" style={{ padding: '80px 24px', borderTop: `1px solid ${CARD_BORDER}` }}>
        <div style={{ maxWidth: 1120, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 56 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: ACCENT, textTransform: 'uppercase', marginBottom: 12 }}>
              Features
            </div>
            <h2 style={{ fontSize: 'clamp(28px, 4vw, 40px)', fontWeight: 800, letterSpacing: '-0.5px', color: '#fff', margin: 0 }}>
              Everything you need in the room
            </h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
            {features.map(({ Icon, title, body }) => (
              <div key={title} style={{
                background: CARD_BG, border: `1px solid ${CARD_BORDER}`,
                borderRadius: 16, padding: '32px 28px',
              }}>
                <div style={{ marginBottom: 18 }}><Icon /></div>
                <h3 style={{ fontSize: 18, fontWeight: 700, color: '#fff', margin: '0 0 10px' }}>{title}</h3>
                <p style={{ fontSize: 14, lineHeight: 1.7, color: MUTED, margin: 0 }}>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── How It Works ── */}
      <section style={{ padding: '80px 24px', borderTop: `1px solid ${CARD_BORDER}` }}>
        <div style={{ maxWidth: 1120, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 56 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: ACCENT, textTransform: 'uppercase', marginBottom: 12 }}>
              How It Works
            </div>
            <h2 style={{ fontSize: 'clamp(28px, 4vw, 40px)', fontWeight: 800, letterSpacing: '-0.5px', color: '#fff', margin: 0 }}>
              Three steps to a better demo
            </h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20 }}>
            {steps.map(({ n, title, body }) => (
              <div key={n} style={{
                background: CARD_BG, border: `1px solid ${CARD_BORDER}`,
                borderRadius: 16, padding: '32px 28px', position: 'relative', overflow: 'hidden',
              }}>
                <div style={{
                  position: 'absolute', top: 20, right: 24,
                  fontSize: 48, fontWeight: 800, color: 'rgba(99,102,241,0.08)', lineHeight: 1,
                  letterSpacing: '-2px', userSelect: 'none',
                }}>{n}</div>
                <div style={{
                  width: 36, height: 36, borderRadius: 10, background: 'rgba(99,102,241,0.15)',
                  border: `1px solid rgba(99,102,241,0.3)`, display: 'flex', alignItems: 'center',
                  justifyContent: 'center', marginBottom: 18,
                  fontSize: 14, fontWeight: 700, color: ACCENT,
                }}>{n}</div>
                <h3 style={{ fontSize: 18, fontWeight: 700, color: '#fff', margin: '0 0 10px' }}>{title}</h3>
                <p style={{ fontSize: 14, lineHeight: 1.7, color: MUTED, margin: 0 }}>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Final CTA ── */}
      <section style={{ padding: '96px 24px', borderTop: `1px solid ${CARD_BORDER}`, position: 'relative', overflow: 'hidden' }}>
        <div style={{
          position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)',
          width: 600, height: 400, pointerEvents: 'none',
          background: 'radial-gradient(ellipse at center, rgba(99,102,241,0.15) 0%, transparent 70%)',
        }} />
        <div style={{ position: 'relative', maxWidth: 600, margin: '0 auto', textAlign: 'center' }}>
          <h2 style={{ fontSize: 'clamp(30px, 4vw, 44px)', fontWeight: 800, letterSpacing: '-0.5px', color: '#fff', margin: '0 0 16px' }}>
            Ready to elevate your demos?
          </h2>
          <p style={{ fontSize: 17, color: MUTED, margin: '0 0 36px', lineHeight: 1.6 }}>
            Join sales teams who run sharper demos and win more deals with DemoStacker.
          </p>
          <Link href="/login" style={{
            background: ACCENT, color: '#fff', fontWeight: 700, fontSize: 16,
            padding: '14px 32px', borderRadius: 12, textDecoration: 'none',
            display: 'inline-flex', alignItems: 'center', gap: 8,
          }}>
            Get started <span>→</span>
          </Link>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer style={{
        borderTop: `1px solid ${CARD_BORDER}`,
        padding: '24px',
        textAlign: 'center',
        fontSize: 13,
        color: 'rgba(229,229,229,0.28)',
      }}>
        © {new Date().getFullYear()} Strategy. All rights reserved.
      </footer>
    </div>
  )
}
