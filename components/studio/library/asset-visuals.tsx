import type { AssetKind } from '@/lib/studio/types'

// Shared visual vocabulary for Library asset cards — extracted from the
// library page so the Org Library components render identical kind badges,
// thumbs and metadata lines. Per-kind accent + badge label key, mirroring the
// design's cv-video/image/slide/pdf.

export const KIND_COLOR: Record<AssetKind, string> = {
  video: 'var(--primary-ink)',
  image: 'var(--coral)',
  slides: 'var(--green)',
  pdf: 'var(--teal)',
}

export const KIND_LABEL: Record<AssetKind, string> = {
  video: 'library.kindVideo',
  image: 'library.kindImage',
  slides: 'library.kindSlides',
  pdf: 'library.kindPdf',
}

export const THUMB_PATTERN =
  'repeating-linear-gradient(135deg, var(--surface-hover) 0 9px, var(--input-bg) 9px 18px)'

export function formatSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = bytes / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`
}

export function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return ''
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function KindIcon({ kind }: { kind: AssetKind }) {
  const common = { width: 11, height: 11, viewBox: '0 0 24 24' } as const
  if (kind === 'video')
    return (
      <svg {...common} fill="currentColor">
        <path d="M8 5v14l11-7z" />
      </svg>
    )
  if (kind === 'image')
    return (
      <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="8.5" cy="9.5" r="1.5" />
        <path d="M21 16l-5-5L5 20" />
      </svg>
    )
  if (kind === 'slides')
    return (
      <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="13" rx="2" />
        <path d="M12 17v3M9 20h6" />
      </svg>
    )
  return (
    <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
    </svg>
  )
}

/** Navy shield — the Certified mark (badge pill, folder counts, queue). */
export function CertifiedShieldIcon({ size = 11 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 2 4.5 5v6c0 4.8 3.2 8 7.5 9.5 4.3-1.5 7.5-4.7 7.5-9.5V5L12 2Z" />
      <path d="m9 11.5 2 2 4-4.5" />
    </svg>
  )
}

/** Filled star for rating displays. */
export function StarIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2l2.9 6.2 6.6.8-4.9 4.6 1.3 6.5L12 16.9 6.1 20.1l1.3-6.5L2.5 9l6.6-.8L12 2Z" />
    </svg>
  )
}
