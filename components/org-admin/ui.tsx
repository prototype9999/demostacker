'use client'

import type { CSSProperties, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

// Shared building blocks for the redesigned Org Admin page. These recreate the
// uploaded design's visual language (cards, setting rows, fields, KPIs, toggles)
// on the app's CSS theme tokens, so they track light/dark and the .cs-app system.
// Anything not yet backed by a backend is rendered greyed-out with a <SoonBadge/>.

/** Small "(soon)" pill for not-yet-available features. Mirrors the editor's soon badge. */
export function SoonBadge() {
  const { t } = useTranslation()
  return (
    <span
      style={{
        fontSize: 9, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em',
        padding: '2px 7px', borderRadius: 'var(--r-pill)', whiteSpace: 'nowrap',
        background: 'var(--surface)', color: 'var(--text-dim)', border: '1px solid var(--border)',
      }}
    >
      {t('orgManage.soon')}
    </span>
  )
}

/** 36×36 rounded tile holding a section icon (primary-soft fill). */
export function IconBox({ children }: { children: ReactNode }) {
  return (
    <span
      style={{
        width: 36, height: 36, borderRadius: 10, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--primary-soft)', color: 'var(--primary-ink)',
      }}
    >
      {children}
    </span>
  )
}

/** Elevated settings card (solid --panel surface). */
export function Card({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      style={{
        background: 'var(--panel)', border: '1px solid var(--border)',
        borderRadius: 'var(--r-lg)', boxShadow: 'var(--sh-sm)', ...style,
      }}
    >
      {children}
    </div>
  )
}

/** Card header: icon + title + description, with optional right-aligned content. */
export function CardHead({
  icon, title, desc, right,
}: { icon?: ReactNode; title: ReactNode; desc?: ReactNode; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, padding: '20px 24px 16px' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 0 }}>
        {icon && <IconBox>{icon}</IconBox>}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 15.5, fontWeight: 800, letterSpacing: '-0.01em', display: 'flex', alignItems: 'center', gap: 8 }}>{title}</div>
          {desc && <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.5, maxWidth: 560 }}>{desc}</div>}
        </div>
      </div>
      {right && <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>{right}</div>}
    </div>
  )
}

/** A divider'd row inside a card: title + description on the left, control on the right. */
export function SettingRow({
  title, desc, control, soon, first,
}: { title: ReactNode; desc?: ReactNode; control: ReactNode; soon?: boolean; first?: boolean }) {
  return (
    <div
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24,
        padding: '16px 24px', borderTop: first ? 'none' : '1px solid var(--border)',
        opacity: soon ? 0.55 : 1,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', letterSpacing: '-0.01em', display: 'flex', alignItems: 'center', gap: 8 }}>
          {title}{soon && <SoonBadge />}
        </div>
        {desc && <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 3, maxWidth: 560, lineHeight: 1.5 }}>{desc}</div>}
      </div>
      <div style={{ flexShrink: 0 }}>{control}</div>
    </div>
  )
}

/** Vertical labelled field (used in grids). */
export function Field({ label, children, soon, style }: { label: ReactNode; children: ReactNode; soon?: boolean; style?: CSSProperties }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, opacity: soon ? 0.55 : 1, ...style }}>
      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '-0.01em', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        {label}{soon && <SoonBadge />}
      </span>
      {children}
    </div>
  )
}

/** Read-only / placeholder field box that looks like an input. */
export function FieldBox({ children, mono, style }: { children: ReactNode; mono?: boolean; style?: CSSProperties }) {
  return (
    <div
      className={mono ? 'mono' : undefined}
      style={{
        display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between',
        background: 'var(--input-bg)', border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
        padding: '11px 13px', fontSize: 14, color: 'var(--text)', minHeight: 44, ...style,
      }}
    >
      {children}
    </div>
  )
}

const Chevron = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--text-dim)', flexShrink: 0 }}>
    <path d="m6 9 6 6 6-6" />
  </svg>
)

/** A disabled (soon) dropdown-styled box: shows a value + chevron but does nothing. */
export function SoonSelect({ value, style }: { value: ReactNode; style?: CSSProperties }) {
  return (
    <FieldBox style={{ cursor: 'not-allowed', ...style }}>
      <span>{value}</span>
      {Chevron}
    </FieldBox>
  )
}

/** On/off switch. Greyed and inert when disabled (used for soon features). */
export function Toggle({
  checked, onChange, disabled, ariaLabel,
}: { checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean; ariaLabel?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange?.(!checked)}
      style={{
        width: 44, height: 24, borderRadius: 'var(--r-pill)', border: 'none', padding: 0,
        position: 'relative', flexShrink: 0, transition: '0.2s var(--ease)',
        background: checked ? 'var(--primary)' : 'var(--border)',
        cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.7 : 1,
      }}
    >
      <span
        style={{
          position: 'absolute', top: 2, left: checked ? 22 : 2, width: 20, height: 20,
          borderRadius: '50%', background: '#fff', transition: '0.2s var(--ease)',
          boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
        }}
      />
    </button>
  )
}

/** KPI stat card. `soon` greys it and shows a badge instead of the sub text. */
export function Kpi({
  icon, label, value, sub, accent, soon,
}: { icon?: ReactNode; label: ReactNode; value: ReactNode; sub?: ReactNode; accent?: boolean; soon?: boolean }) {
  return (
    <div
      style={{
        background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--r-lg)',
        boxShadow: 'var(--sh-sm)', padding: '18px 20px', opacity: soon ? 0.6 : 1,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--text-muted)', fontSize: 12.5, fontWeight: 600, marginBottom: 14 }}>
        {icon && <span style={{ color: 'var(--primary-ink)', display: 'inline-flex' }}>{icon}</span>}
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>{label}{soon && <SoonBadge />}</span>
      </div>
      <div className="mono" style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.03em', color: 'var(--text)', lineHeight: 1 }}>
        {value}
      </div>
      {sub && (
        <div style={{ marginTop: 11, fontSize: 12.5, fontWeight: accent ? 700 : 400, color: accent ? 'var(--green)' : 'var(--text-muted)' }}>
          {sub}
        </div>
      )}
    </div>
  )
}

/** Thin progress bar with a fill width (0–100). */
export function Bar({ pct }: { pct: number }) {
  return (
    <div style={{ height: 7, width: '100%', borderRadius: 'var(--r-pill)', background: 'var(--surface-hover)', overflow: 'hidden' }}>
      <div style={{ height: '100%', borderRadius: 'var(--r-pill)', background: 'var(--primary)', width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  )
}

/** A monochrome status pill (Active / Disabled / etc). */
export function StatusPill({ tone, children }: { tone: 'green' | 'rose' | 'muted' | 'orange'; children: ReactNode }) {
  const map: Record<string, { bg: string; fg: string }> = {
    green: { bg: 'var(--green-soft)', fg: 'var(--green)' },
    rose: { bg: 'var(--rose-soft)', fg: 'var(--rose)' },
    orange: { bg: 'var(--primary-soft)', fg: 'var(--primary-ink)' },
    muted: { bg: 'var(--surface)', fg: 'var(--text-muted)' },
  }
  const s = map[tone]
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, padding: '3px 9px', borderRadius: 'var(--r-pill)', background: s.bg, color: s.fg, whiteSpace: 'nowrap' }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor' }} />
      {children}
    </span>
  )
}

/** Two-column responsive grid used for field pairs. */
export function Grid2({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, ...style }}>{children}</div>
}
