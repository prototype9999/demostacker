import Link from 'next/link'
import Image from 'next/image'

const NAVY   = '#162447'
const ORANGE = '#F47B20'
const TEXT   = '#162447'
const MUTED  = '#5B6880'


function IconHub() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={ORANGE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1"/>
      <rect x="14" y="3" width="7" height="7" rx="1"/>
      <rect x="3" y="14" width="7" height="7" rx="1"/>
      <rect x="14" y="14" width="7" height="7" rx="1"/>
    </svg>
  )
}

function IconAnnotate() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={ORANGE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9"/>
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/>
    </svg>
  )
}

function IconCalc() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={ORANGE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10"/>
      <line x1="12" y1="20" x2="12" y2="4"/>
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
    body: 'Draw arrows, circles, and notes directly on paused content in real time. Make complex points stick, then clear the canvas with one click.',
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
    <div style={{ background: '#fff', color: TEXT, fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh' }}>

      {/* ── Nav ── */}
      <nav style={{
        position: 'sticky', top: 0, zIndex: 50,
        background: 'rgba(255,255,255,0.92)',
        borderBottom: '1px solid rgba(22,36,71,0.08)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}>
        <div style={{ maxWidth: 1120, margin: '0 auto', padding: '0 24px', height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <Image src="/demostacker_logo.png" alt="DemoStacker" width={200} height={48} priority style={{ height: 40, width: 'auto' }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
            <Link href="/whats-new" style={{ color: TEXT, fontWeight: 600, fontSize: 14, textDecoration: 'none' }}>
              What&apos;s New
            </Link>
            <Link href="/login" style={{
              background: ORANGE, color: '#fff', fontWeight: 600, fontSize: 14,
              padding: '9px 22px', borderRadius: 999, textDecoration: 'none',
            }}>
              Sign In
            </Link>
          </div>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section style={{
        padding: '100px 24px 96px',
        background: 'linear-gradient(160deg, #fff 0%, #F5F7FF 100%)',
        position: 'relative', overflow: 'hidden',
      }}>
        {/* Decorative dot grid */}
        <div style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          backgroundImage: 'radial-gradient(rgba(22,36,71,0.06) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }} />
        {/* Orange glow */}
        <div style={{
          position: 'absolute', top: '-20%', right: '-5%', width: 500, height: 500,
          borderRadius: '50%', pointerEvents: 'none',
          background: 'radial-gradient(circle, rgba(244,123,32,0.08) 0%, transparent 70%)',
        }} />

        <div style={{ position: 'relative', maxWidth: 760, margin: '0 auto', textAlign: 'center' }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 700,
            letterSpacing: '0.1em', color: ORANGE, textTransform: 'uppercase', marginBottom: 22,
            padding: '5px 14px', borderRadius: 999,
            border: `1px solid rgba(244,123,32,0.3)`,
            background: 'rgba(244,123,32,0.07)',
          }}>
            For Sales Teams
          </div>

          <h1 style={{
            fontSize: 'clamp(40px, 6vw, 68px)', fontWeight: 800,
            lineHeight: 1.08, letterSpacing: '-2px',
            color: NAVY, margin: '0 0 8px',
          }}>
            Demo smarter.
          </h1>
          <h1 style={{
            fontSize: 'clamp(40px, 6vw, 68px)', fontWeight: 800,
            lineHeight: 1.08, letterSpacing: '-2px',
            color: ORANGE, margin: '0 0 28px',
          }}>
            Close faster.
          </h1>

          <p style={{ fontSize: 18, lineHeight: 1.75, color: MUTED, maxWidth: 540, margin: '0 auto 44px' }}>
            DemoStacker organizes your demo content, lets you annotate live, and calculates ROI on the spot — so every customer conversation lands.
          </p>

          <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link href="/login" style={{
              background: ORANGE, color: '#fff', fontWeight: 700, fontSize: 15,
              padding: '14px 30px', borderRadius: 12, textDecoration: 'none',
              display: 'inline-flex', alignItems: 'center', gap: 6,
              boxShadow: '0 4px 14px rgba(244,123,32,0.35)',
            }}>
              Sign In <span>→</span>
            </Link>
            <a href="#features" style={{
              background: '#fff', color: NAVY, fontWeight: 600, fontSize: 15,
              padding: '14px 30px', borderRadius: 12, textDecoration: 'none',
              border: '1.5px solid rgba(22,36,71,0.15)',
              display: 'inline-flex', alignItems: 'center', gap: 6,
            }}>
              See how it works <span style={{ fontSize: 13 }}>↓</span>
            </a>
          </div>
        </div>
      </section>

      {/* ── Features ── */}
      <section id="features" style={{ padding: '88px 24px', background: '#fff' }}>
        <div style={{ maxWidth: 1120, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 56 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: ORANGE, textTransform: 'uppercase', marginBottom: 12 }}>
              Features
            </div>
            <h2 style={{ fontSize: 'clamp(26px, 4vw, 38px)', fontWeight: 800, letterSpacing: '-0.5px', color: NAVY, margin: 0 }}>
              Everything you need in the room
            </h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 22 }}>
            {features.map(({ Icon, title, body }) => (
              <div key={title} style={{
                background: '#fff',
                border: '1.5px solid rgba(22,36,71,0.08)',
                borderRadius: 16, padding: '32px 28px',
                boxShadow: '0 1px 4px rgba(0,0,0,0.04), 0 8px 20px rgba(0,0,0,0.04)',
              }}>
                <div style={{
                  width: 48, height: 48, borderRadius: 12,
                  background: 'rgba(244,123,32,0.08)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  marginBottom: 20,
                }}>
                  <Icon />
                </div>
                <h3 style={{ fontSize: 17, fontWeight: 700, color: NAVY, margin: '0 0 10px' }}>{title}</h3>
                <p style={{ fontSize: 14, lineHeight: 1.75, color: MUTED, margin: 0 }}>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── How It Works ── */}
      <section style={{ padding: '88px 24px', background: '#F5F7FF' }}>
        <div style={{ maxWidth: 1120, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 56 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: ORANGE, textTransform: 'uppercase', marginBottom: 12 }}>
              How It Works
            </div>
            <h2 style={{ fontSize: 'clamp(26px, 4vw, 38px)', fontWeight: 800, letterSpacing: '-0.5px', color: NAVY, margin: 0 }}>
              Three steps to a better demo
            </h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 22 }}>
            {steps.map(({ n, title, body }) => (
              <div key={n} style={{
                background: '#fff', borderRadius: 16, padding: '32px 28px',
                border: '1.5px solid rgba(22,36,71,0.07)',
                boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
                position: 'relative', overflow: 'hidden',
              }}>
                <div style={{
                  position: 'absolute', top: 16, right: 20,
                  fontSize: 52, fontWeight: 800,
                  color: 'rgba(244,123,32,0.07)', lineHeight: 1,
                  letterSpacing: '-2px', userSelect: 'none',
                }}>{n}</div>
                <div style={{
                  width: 36, height: 36, borderRadius: 10,
                  background: NAVY, color: '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 13, fontWeight: 700, marginBottom: 18,
                }}>{n}</div>
                <h3 style={{ fontSize: 17, fontWeight: 700, color: NAVY, margin: '0 0 10px' }}>{title}</h3>
                <p style={{ fontSize: 14, lineHeight: 1.75, color: MUTED, margin: 0 }}>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Final CTA ── */}
      <section style={{
        padding: '100px 24px',
        background: NAVY,
        position: 'relative', overflow: 'hidden',
      }}>
        <div style={{
          position: 'absolute', top: '50%', right: '-5%', transform: 'translateY(-50%)',
          width: 500, height: 500, borderRadius: '50%', pointerEvents: 'none',
          background: 'radial-gradient(circle, rgba(244,123,32,0.15) 0%, transparent 65%)',
        }} />
        <div style={{ position: 'relative', maxWidth: 600, margin: '0 auto', textAlign: 'center' }}>
          <h2 style={{ fontSize: 'clamp(28px, 4vw, 42px)', fontWeight: 800, letterSpacing: '-0.5px', color: '#fff', margin: '0 0 16px' }}>
            Ready to elevate your demos?
          </h2>
          <p style={{ fontSize: 17, color: 'rgba(255,255,255,0.65)', margin: '0 0 40px', lineHeight: 1.7 }}>
            Give your sales team the unfair advantage — organized content, live annotations, and instant ROI.
          </p>
          <Link href="/login" style={{
            background: ORANGE, color: '#fff', fontWeight: 700, fontSize: 16,
            padding: '15px 34px', borderRadius: 12, textDecoration: 'none',
            display: 'inline-flex', alignItems: 'center', gap: 8,
            boxShadow: '0 4px 20px rgba(244,123,32,0.4)',
          }}>
            Get started <span>→</span>
          </Link>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer style={{
        background: NAVY,
        borderTop: '1px solid rgba(255,255,255,0.06)',
        padding: '24px',
        textAlign: 'center',
        fontSize: 13,
        color: 'rgba(255,255,255,0.28)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 10 }}>
          <Link href="/privacy" style={{ color: 'rgba(255,255,255,0.55)', fontWeight: 600, textDecoration: 'none' }}>
            Privacy Policy
          </Link>
          <Link href="/whats-new" style={{ color: 'rgba(255,255,255,0.55)', fontWeight: 600, textDecoration: 'none' }}>
            What&apos;s New
          </Link>
        </div>
        © {new Date().getFullYear()} DemoStacker. All rights reserved.
      </footer>
    </div>
  )
}
