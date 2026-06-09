import Link from 'next/link'
import Image from 'next/image'
import { RELEASES } from '@/lib/changelog'

// Public release-notes page (no login required). Uses the marketing site's
// light styling. Content comes from lib/changelog.ts.
const NAVY = '#162447'
const ORANGE = '#F47B20'
const TEXT = '#162447'
const MUTED = '#5B6880'
const GREEN = '#15803d'

function fmtDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function WhatsNewPage() {
  return (
    <div style={{ background: '#fff', color: TEXT, fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh' }}>
      {/* Nav — matches the landing page */}
      <nav style={{
        position: 'sticky', top: 0, zIndex: 50,
        background: 'rgba(255,255,255,0.92)',
        borderBottom: '1px solid rgba(22,36,71,0.08)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}>
        <div style={{ maxWidth: 1120, margin: '0 auto', padding: '0 24px', height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}>
            <Image src="/demostacker_logo.png" alt="DemoStacker" width={200} height={48} priority style={{ height: 40, width: 'auto' }} />
          </Link>
          <Link href="/login" style={{
            background: ORANGE, color: '#fff', fontWeight: 600, fontSize: 14,
            padding: '9px 22px', borderRadius: 999, textDecoration: 'none',
          }}>
            Sign In
          </Link>
        </div>
      </nav>

      {/* Content */}
      <div style={{ maxWidth: 820, margin: '0 auto', padding: '48px 24px 80px' }}>
        <h1 style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.02em', margin: 0, color: NAVY }}>What&apos;s New</h1>
        <p style={{ color: MUTED, fontSize: 16, marginTop: 8 }}>Major enhancements and new features, by release.</p>

        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: MUTED, margin: '34px 0 14px' }}>
          Release Notes
        </div>

        {RELEASES.map((release, i) => (
          <div
            key={release.version}
            style={{ border: '1px solid rgba(22,36,71,0.1)', borderRadius: 18, background: '#fff', boxShadow: '0 1px 2px rgba(22,36,71,0.04)', padding: '20px 22px', marginBottom: 18 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 800, fontSize: 13, color: ORANGE, background: 'rgba(244,123,32,0.12)', padding: '3px 10px', borderRadius: 999 }}>
                  {release.version}
                </span>
                {i === 0 && (
                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase', color: GREEN, background: 'rgba(21,128,61,0.12)', padding: '3px 9px', borderRadius: 999 }}>
                    Latest
                  </span>
                )}
                {release.headline && (
                  <span style={{ fontWeight: 700, fontSize: 15, color: NAVY }}>{release.headline}</span>
                )}
              </div>
              <span style={{ color: MUTED, fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>{fmtDate(release.date)}</span>
            </div>

            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 11 }}>
              {release.items.map((item) => (
                <li key={item.title} style={{ display: 'flex', gap: 11 }}>
                  <span aria-hidden style={{ flexShrink: 0, width: 7, height: 7, marginTop: 7, borderRadius: 999, background: ORANGE }} />
                  <span style={{ fontSize: 14, lineHeight: 1.55 }}>
                    <b style={{ fontWeight: 700, color: NAVY }}>{item.title}</b>
                    <span style={{ color: MUTED }}> — {item.description}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}
