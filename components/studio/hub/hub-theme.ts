import type { CSSProperties } from 'react'
import type { HubBrand, HubItem, HubPage, HubPaletteKey, HubStat, HubTemplate, HubTextOverride } from '@/lib/studio/hub-types'

// Palette / template metadata + inline-editing slot resolution for Content Hub.
// The customer accent (--acc) is the HUB's brand colour, applied as local
// inline CSS vars on the branded surfaces. DemoStacker orange is the default.

export interface HubPaletteDef {
  key: Exclude<HubPaletteKey, 'custom'>
  hex: string
  soft: string
  /** i18n key under contentHub.editor for the display name. */
  nameKey: string
}

export const PALETTES: HubPaletteDef[] = [
  { key: 'demostacker', hex: '#FA7A05', soft: 'rgba(250,122,5,.1)', nameKey: 'paletteDemoStacker' },
  { key: 'indigo', hex: '#4f46e5', soft: 'rgba(79,70,229,.1)', nameKey: 'paletteIndigo' },
  { key: 'emerald', hex: '#0f766e', soft: 'rgba(15,118,110,.1)', nameKey: 'paletteEmerald' },
  { key: 'rose', hex: '#be123c', soft: 'rgba(190,18,60,.1)', nameKey: 'paletteRose' },
  { key: 'amber', hex: '#b45309', soft: 'rgba(180,83,9,.1)', nameKey: 'paletteAmber' },
]

function hexToSoft(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return 'rgba(250,122,5,.1)'
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},.1)`
}

/** Resolve a hub brand to its accent pair, applied as inline --acc/--acc-soft. */
export function accentOf(brand: HubBrand | null | undefined): { acc: string; accSoft: string } {
  const palette = brand?.palette ?? 'demostacker'
  if (palette === 'custom' && brand?.custom_hex) {
    const hex = brand.custom_hex.startsWith('#') ? brand.custom_hex : `#${brand.custom_hex}`
    return { acc: hex, accSoft: hexToSoft(hex) }
  }
  const def = PALETTES.find((p) => p.key === palette) ?? PALETTES[0]
  return { acc: def.hex, accSoft: def.soft }
}

/** CSS custom-property style object for a branded surface root. */
export function accentStyle(brand: HubBrand | null | undefined): Record<string, string> {
  const { acc, accSoft } = accentOf(brand)
  const style: Record<string, string> = { '--acc': acc, '--acc-soft': accSoft }
  if (brand?.logo_size) style['--logo-size'] = `${brand.logo_size}px`
  if (brand?.logo_fit === 'contain') style['--logo-fit'] = 'contain'
  // Partner logo row scale; the CSS fallback is 2 (md), so absent = Medium.
  if (brand?.logos_size) style['--plogo-scale'] = { sm: '1.5', md: '2', lg: '4' }[brand.logos_size]
  return style
}

// ─── Templates ────────────────────────────────────────────────────────────────

export interface HubTemplateDef {
  key: HubTemplate
  /** i18n keys under contentHub.editor. */
  nameKey: string
  descKey: string
  /** Section arrangement flags consumed by CollectionPage. */
  heroMediaFirst: boolean
  compactHero: boolean
  showStats: boolean
  showGrid: boolean
  showClosing: boolean
  /** Render the content grid as a numbered step list (onboarding). */
  gridAsList: boolean
  /** Render the Q&A accordion (topics as sections) instead of the content grid. */
  showQa: boolean
  /** Partner logo row ("logo + logo") between the nav and the hero (partner). */
  showLogos: boolean
  /** Render the content grid as a bento — spanning cells in a fixed repeating pattern. */
  bentoGrid: boolean
  /** Hero = centered partner logos + supporting line + big headline; no eyebrow,
   *  CTAs or hero media. Moves the showLogos row inside the hero (partner). */
  logoHero: boolean
  /** Render content items as alternating full-width copy/media split sections
   *  instead of the card grid (partner). */
  splitSections: boolean
}

export const TEMPLATES: HubTemplateDef[] = [
  { key: 'eval', nameKey: 'tplEvalName', descKey: 'tplEvalDesc', heroMediaFirst: false, compactHero: false, showStats: true, showGrid: true, showClosing: true, gridAsList: false, showQa: false, showLogos: false, bentoGrid: false, logoHero: false, splitSections: false },
  { key: 'event', nameKey: 'tplEventName', descKey: 'tplEventDesc', heroMediaFirst: true, compactHero: false, showStats: false, showGrid: true, showClosing: true, gridAsList: false, showQa: false, showLogos: false, bentoGrid: false, logoHero: false, splitSections: false },
  { key: 'partner', nameKey: 'tplPartnerName', descKey: 'tplPartnerDesc', heroMediaFirst: false, compactHero: false, showStats: true, showGrid: true, showClosing: true, gridAsList: false, showQa: false, showLogos: true, bentoGrid: false, logoHero: true, splitSections: true },
  { key: 'exec', nameKey: 'tplExecName', descKey: 'tplExecDesc', heroMediaFirst: false, compactHero: true, showStats: true, showGrid: false, showClosing: true, gridAsList: false, showQa: false, showLogos: false, bentoGrid: false, logoHero: false, splitSections: false },
  { key: 'onboarding', nameKey: 'tplOnbName', descKey: 'tplOnbDesc', heroMediaFirst: false, compactHero: false, showStats: false, showGrid: true, showClosing: true, gridAsList: true, showQa: false, showLogos: false, bentoGrid: false, logoHero: false, splitSections: false },
  { key: 'qa', nameKey: 'tplQaName', descKey: 'tplQaDesc', heroMediaFirst: false, compactHero: true, showStats: true, showGrid: false, showClosing: true, gridAsList: false, showQa: true, showLogos: false, bentoGrid: false, logoHero: false, splitSections: false },
]

export function templateDef(key: HubTemplate | undefined): HubTemplateDef {
  return TEMPLATES.find((t) => t.key === key) ?? TEMPLATES[0]
}

// ─── Inline-edit slot resolution ─────────────────────────────────────────────

/** Content band capacity — metrics and buttons combined. */
export const MAX_BAND_ITEMS = 6

/** Partner logo row capacity (partner template). */
export const MAX_PARTNER_LOGOS = 4

/** Resource tiles under the Q&A accordion — one clean row of the 3-col grid. */
export const MAX_QA_ASSETS = 3

/** Default stats shown until the user edits them (values stay literal). */
export function defaultStats(t: (k: string) => string): HubStat[] {
  return [
    { value: '42%', label: t('contentHub.canvas.stat1Label') },
    { value: '$1.2M', label: t('contentHub.canvas.stat2Label') },
    { value: '6 wks', label: t('contentHub.canvas.stat3Label') },
  ]
}

export interface ResolvedSlot {
  text: string
  style: CSSProperties
  href?: string
}

/**
 * Resolve an inline-editable slot: the user's override wins; otherwise the
 * i18n default for the slot (so unedited hubs localize). Formatting flags map
 * to whole-element styles.
 */
export function resolveSlot(
  page: HubPage | null | undefined,
  slot: string,
  fallback: string,
): ResolvedSlot {
  const o: HubTextOverride | undefined = page?.overrides?.[slot]
  const style: CSSProperties = {}
  if (o?.bold) style.fontWeight = 800
  if (o?.italic) style.fontStyle = 'italic'
  if (o?.underline) style.textDecoration = 'underline'
  if (o?.sizeDelta) style.fontSize = `calc(1em * ${1 + 0.08 * o.sizeDelta})`
  if (o?.align) style.textAlign = o.align
  return { text: o?.text ?? fallback, style, href: o?.href }
}

/** Slots that get the link button in the inline toolbar. */
export const CTA_SLOTS = new Set(['nav.cta', 'hero.ctaPrimary', 'hero.ctaSecondary', 'closing.cta'])

/**
 * Slots the creator can delete from the page (buttons + optional labels).
 * Structural slots (headings, brand name) are intentionally excluded so the
 * layout can't be broken.
 */
export const DELETABLE_SLOTS = new Set([
  'hero.eyebrow',
  'hero.lede',
  'hero.ctaPrimary',
  'hero.ctaSecondary',
  'nav.cta',
  'grid.subtitle',
  'qa.subtitle',
  'qaAssets.title',
  'closing.p',
  'closing.cta',
  // Booth landing (the headline is structural and stays).
  'booth.tagline',
  'booth.subline',
])

/** Friendly i18n key (under contentHub.editor) for each deletable slot — used by the restore list. */
export const SLOT_LABEL_KEYS: Record<string, string> = {
  'hero.eyebrow': 'slotHeroEyebrow',
  'hero.lede': 'slotHeroLede',
  'hero.ctaPrimary': 'slotCtaPrimary',
  'hero.ctaSecondary': 'slotCtaSecondary',
  'nav.cta': 'slotNavCta',
  'grid.subtitle': 'slotGridSubtitle',
  'qa.subtitle': 'slotQaSubtitle',
  'qaAssets.title': 'slotQaAssetsTitle',
  'closing.p': 'slotClosingP',
  'closing.cta': 'slotClosingCta',
  'booth.tagline': 'slotBoothTagline',
  'booth.subline': 'slotBoothSubline',
}

// ─── Misc display helpers ────────────────────────────────────────────────────

/** Localized kind chip label for a content item (demo wins over content_type). */
export function kindLabel(item: Pick<HubItem, 'source' | 'content_type'>, t: (k: string) => string): string {
  if (item.source === 'demo') return t('contentHub.kind.demo')
  switch (item.content_type) {
    case 'video': return t('contentHub.kind.video')
    case 'image': return t('contentHub.kind.image')
    case 'pdf': return t('contentHub.kind.pdf')
    case 'slides': return t('contentHub.kind.slides')
    case 'embed': return t('contentHub.kind.website')
    default: return t('contentHub.kind.link')
  }
}

/** Stable avatar class (avA..avD) from an owner id. */
export function avatarClass(id: string): string {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return ['avA', 'avB', 'avC', 'avD'][Math.abs(h) % 4]
}

export function initialsOf(name: string | null | undefined, fallback = 'U'): string {
  const parts = (name ?? '').trim().split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || fallback
}

/** First glyph used for the brand mark when no logo is uploaded. */
export function brandInitial(name: string | null | undefined): string {
  return (name ?? '').trim().charAt(0).toUpperCase() || 'A'
}

/**
 * Relative time like "2h ago" via i18n plurals. `t` is react-i18next's t.
 */
export function timeAgo(t: (k: string, o?: Record<string, unknown>) => string, iso: string | null | undefined): string {
  if (!iso) return ''
  const then = Date.parse(iso)
  if (Number.isNaN(then)) return ''
  const mins = Math.max(0, Math.round((Date.now() - then) / 60000))
  if (mins < 1) return t('contentHub.time.justNow')
  if (mins < 60) return t('contentHub.time.minutesAgo', { count: mins })
  const hours = Math.round(mins / 60)
  if (hours < 24) return t('contentHub.time.hoursAgo', { count: hours })
  const days = Math.round(hours / 24)
  return t('contentHub.time.daysAgo', { count: days })
}
