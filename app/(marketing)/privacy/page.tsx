import Link from 'next/link'
import Image from 'next/image'
import type { Metadata } from 'next'

// Public privacy policy (no login required). Uses the marketing site's light
// styling. Written as a single canonical English legal document — the same
// approach as the public /whats-new page — so it stays consistent for the
// Chrome Web Store review of the DemoStacker browser extension.
const NAVY = '#162447'
const ORANGE = '#F47B20'
const TEXT = '#162447'
const MUTED = '#5B6880'

const LAST_UPDATED = 'June 26, 2026'
const CONTACT_EMAIL = 'privacy@demostacker.com'

export const metadata: Metadata = {
  title: 'Privacy Policy — DemoStacker',
  description:
    'How DemoStacker collects, uses, stores, and protects your information across our web app and browser extension.',
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ marginTop: 36 }}>
      <h2 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.01em', color: NAVY, margin: '0 0 12px' }}>
        {title}
      </h2>
      <div style={{ fontSize: 15.5, lineHeight: 1.75, color: TEXT }}>{children}</div>
    </section>
  )
}

const p: React.CSSProperties = { margin: '0 0 14px' }
const ul: React.CSSProperties = { margin: '0 0 14px', paddingLeft: 22, display: 'flex', flexDirection: 'column', gap: 8 }
const li: React.CSSProperties = { lineHeight: 1.7 }
const linkStyle: React.CSSProperties = { color: ORANGE, fontWeight: 600, textDecoration: 'none' }

export default function PrivacyPage() {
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
      <article style={{ maxWidth: 820, margin: '0 auto', padding: '48px 24px 80px' }}>
        <h1 style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.02em', margin: 0, color: NAVY }}>Privacy Policy</h1>
        <p style={{ color: MUTED, fontSize: 15, marginTop: 8 }}>Last updated: {LAST_UPDATED}</p>

        <p style={{ ...p, marginTop: 24 }}>
          This Privacy Policy explains how DemoStacker (&ldquo;DemoStacker,&rdquo; &ldquo;we,&rdquo; &ldquo;us,&rdquo; or
          &ldquo;our&rdquo;) collects, uses, stores, shares, and protects information when you use our website, web
          application, and browser extension (together, the &ldquo;Services&rdquo;). We have written it to be clear and
          to comply with the Chrome Web Store&apos;s User Data Policy, including the Limited Use requirements, as well as
          applicable privacy laws such as the GDPR and CCPA. By using the Services, you agree to the practices described
          here.
        </p>

        <Section title="1. Information We Collect">
          <p style={p}>We collect only the information needed to provide and improve the Services:</p>
          <ul style={ul}>
            <li style={li}>
              <b>Account information.</b> When you sign up or sign in, we collect your name, email address, and
              authentication identifiers. If you sign in through a third-party provider (such as Google), we receive
              basic profile information you authorize.
            </li>
            <li style={li}>
              <b>Content you create.</b> Demo videos, PDFs, slides, annotations, ROI calculator inputs, and other assets
              you upload or generate in order to use the Services.
            </li>
            <li style={li}>
              <b>Usage and device data.</b> Log data such as IP address, browser type, pages or features used, and
              timestamps, collected to keep the Services secure and reliable.
            </li>
            <li style={li}>
              <b>Browser extension data.</b> When you explicitly trigger a capture (the extension popup or the on-page
              &ldquo;Capture screen&rdquo; button), the DemoStacker extension reads the current page&apos;s content — its
              HTML, styles, fonts, and images — to build a self-contained copy (a &ldquo;screen&rdquo;), and uploads that
              copy to your own DemoStacker account using a short-lived token you authorize. It captures only the page you
              choose, and only on that explicit action; it does not capture pages in the background, track your browsing
              history, or send data anywhere other than your DemoStacker account.
            </li>
          </ul>
          <p style={{ ...p, marginBottom: 0 }}>
            We do <b>not</b> knowingly collect personal information from children under 13 (or the minimum age required
            in your jurisdiction).
          </p>
        </Section>

        <Section title="2. How We Use Information">
          <p style={p}>We use the information we collect to:</p>
          <ul style={{ ...ul, marginBottom: 0 }}>
            <li style={li}>Provide, operate, maintain, and secure the Services;</li>
            <li style={li}>Authenticate you and protect your account;</li>
            <li style={li}>Store and display the demo content and settings you create;</li>
            <li style={li}>Respond to support requests and communicate service-related notices;</li>
            <li style={li}>Diagnose problems, prevent abuse, and improve features and performance; and</li>
            <li style={li}>Comply with legal obligations.</li>
          </ul>
        </Section>

        <Section title="3. Limited Use of Information">
          <p style={{ ...p, marginBottom: 0 }}>
            Our use of information received from Google APIs adheres to the{' '}
            <a
              href="https://developer.chrome.com/docs/webstore/program-policies/limited-use"
              target="_blank"
              rel="noopener noreferrer"
              style={linkStyle}
            >
              Chrome Web Store User Data Policy
            </a>
            , including the Limited Use requirements. We do not sell your personal information, we do not use it for
            advertising, and we do not transfer or use it for purposes unrelated to providing or improving the Services,
            except as required for security, to comply with applicable law, or as part of a merger or acquisition with
            equivalent privacy protections.
          </p>
        </Section>

        <Section title="4. How We Share Information">
          <p style={p}>We do not sell your personal information. We share information only in these limited cases:</p>
          <ul style={{ ...ul, marginBottom: 0 }}>
            <li style={li}>
              <b>Service providers.</b> Vetted vendors that host, store, or process data on our behalf (for example,
              cloud hosting and database providers) under contracts that require them to protect your data.
            </li>
            <li style={li}>
              <b>Within your organization.</b> If your account belongs to a team or organization, content you share may
              be visible to other members and administrators of that workspace.
            </li>
            <li style={li}>
              <b>Legal and safety.</b> When required by law, legal process, or to protect the rights, property, or
              safety of DemoStacker, our users, or the public.
            </li>
            <li style={li}>
              <b>Business transfers.</b> In connection with a merger, acquisition, or sale of assets, subject to this
              Policy.
            </li>
          </ul>
        </Section>

        <Section title="5. Data Storage and Security">
          <p style={{ ...p, marginBottom: 0 }}>
            We use industry-standard technical and organizational safeguards — including encryption in transit, access
            controls, and authentication — to protect your information. No method of transmission or storage is
            completely secure, but we work to protect your data and to limit access to those who need it to operate the
            Services. We retain information for as long as your account is active or as needed to provide the Services
            and meet legal obligations.
          </p>
        </Section>

        <Section title="6. Your Rights and Choices">
          <p style={p}>
            Depending on where you live, you may have rights to access, correct, export, or delete your personal
            information, and to object to or restrict certain processing. You can:
          </p>
          <ul style={ul}>
            <li style={li}>Review and update your account information from within the app;</li>
            <li style={li}>Delete content you have created; and</li>
            <li style={li}>
              Request access to or deletion of your data by contacting us at the address below. We will respond within
              the time required by applicable law.
            </li>
          </ul>
          <p style={{ ...p, marginBottom: 0 }}>
            You can uninstall the browser extension at any time to stop all data collection by the extension.
          </p>
        </Section>

        <Section title="7. International Users">
          <p style={{ ...p, marginBottom: 0 }}>
            We may process and store information in countries other than the one in which you reside. Where required, we
            use appropriate safeguards for cross-border transfers consistent with applicable data protection laws.
          </p>
        </Section>

        <Section title="8. Changes to This Policy">
          <p style={{ ...p, marginBottom: 0 }}>
            We may update this Privacy Policy from time to time. When we make material changes, we will update the
            &ldquo;Last updated&rdquo; date above and, where appropriate, provide additional notice. Your continued use
            of the Services after an update means you accept the revised Policy.
          </p>
        </Section>

        <Section title="9. Contact Us">
          <p style={{ ...p, marginBottom: 0 }}>
            If you have questions about this Privacy Policy or how we handle your information, contact us at{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} style={linkStyle}>{CONTACT_EMAIL}</a>.
          </p>
        </Section>
      </article>

      {/* Footer — matches the landing page */}
      <footer style={{
        background: NAVY,
        borderTop: '1px solid rgba(255,255,255,0.06)',
        padding: '24px',
        textAlign: 'center',
        fontSize: 13,
        color: 'rgba(255,255,255,0.28)',
      }}>
        © {new Date().getFullYear()} DemoStacker. All rights reserved.
      </footer>
    </div>
  )
}
