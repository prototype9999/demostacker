import type { HubBrand } from '@/lib/studio/hub-types'

// Predefined typeface families for the Content Hub brand panel. The chosen key
// is stored in HubBrand.typeface and applied as an inline --font-sans override
// on the branded surface roots (same pattern as the accent vars). Every family is
// self-hosted in app/fonts.css: add the @font-face rules there when adding one here.

export interface HubTypefaceDef {
  key: string
  /** Family display name — a proper noun, shown untranslated. */
  label: string
  /** font-family stack applied to the branded page. */
  stack: string
  serif?: boolean
}

export const HUB_TYPEFACES: HubTypefaceDef[] = [
  { key: 'plus-jakarta-sans', label: 'Plus Jakarta Sans', stack: "'Plus Jakarta Sans','Inter',system-ui,sans-serif" },
  { key: 'inter', label: 'Inter', stack: "'Inter',system-ui,sans-serif" },
  { key: 'space-grotesk', label: 'Space Grotesk', stack: "'Space Grotesk','Inter',system-ui,sans-serif" },
  { key: 'dm-sans', label: 'DM Sans', stack: "'DM Sans','Inter',system-ui,sans-serif" },
  { key: 'lora', label: 'Lora', stack: "'Lora',Georgia,serif", serif: true },
  { key: 'ibm-plex-serif', label: 'IBM Plex Serif', stack: "'IBM Plex Serif',Georgia,serif", serif: true },
]

export const DEFAULT_TYPEFACE = HUB_TYPEFACES[0].key

/** Resolve a stored typeface key; unknown/legacy values degrade to the default. */
export function typefaceDef(key: string | null | undefined): HubTypefaceDef {
  return HUB_TYPEFACES.find((f) => f.key === key) ?? HUB_TYPEFACES[0]
}

/** Inline --font-sans override for a branded surface root ({} for the default). */
export function typefaceStyle(brand: HubBrand | null | undefined): Record<string, string> {
  const def = typefaceDef(brand?.typeface)
  return def.key === DEFAULT_TYPEFACE ? {} : { '--font-sans': def.stack }
}
