'use client'

import { useEffect } from 'react'
import type { HubBrand } from '@/lib/studio/hub-types'

// Predefined typeface families for the Content Hub brand panel. The chosen key
// is stored in HubBrand.typeface and applied as an inline --font-sans override
// on the branded surface roots (same pattern as the accent vars).

export interface HubTypefaceDef {
  key: string
  /** Family display name — a proper noun, shown untranslated. */
  label: string
  /** font-family stack applied to the branded page. */
  stack: string
  /** Google Fonts css2 family spec; null when the family ships with the app bundle. */
  google: string | null
  serif?: boolean
}

export const HUB_TYPEFACES: HubTypefaceDef[] = [
  { key: 'plus-jakarta-sans', label: 'Plus Jakarta Sans', stack: "'Plus Jakarta Sans','Inter',system-ui,sans-serif", google: null },
  { key: 'inter', label: 'Inter', stack: "'Inter',system-ui,sans-serif", google: null },
  { key: 'space-grotesk', label: 'Space Grotesk', stack: "'Space Grotesk','Inter',system-ui,sans-serif", google: 'Space+Grotesk:wght@300..700' },
  { key: 'dm-sans', label: 'DM Sans', stack: "'DM Sans','Inter',system-ui,sans-serif", google: 'DM+Sans:opsz,wght@9..40,400..800' },
  { key: 'lora', label: 'Lora', stack: "'Lora',Georgia,serif", google: 'Lora:ital,wght@0,400..700;1,400..700', serif: true },
  { key: 'ibm-plex-serif', label: 'IBM Plex Serif', stack: "'IBM Plex Serif',Georgia,serif", google: 'IBM+Plex+Serif:ital,wght@0,400;0,600;0,700;1,400', serif: true },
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

function injectFontLink(id: string, families: string[]) {
  if (typeof document === 'undefined' || families.length === 0) return
  if (document.getElementById(id)) return
  const link = document.createElement('link')
  link.id = id
  link.rel = 'stylesheet'
  link.href = `https://fonts.googleapis.com/css2?${families.map((f) => `family=${f}`).join('&')}&display=swap`
  document.head.appendChild(link)
}

/** Load the Google Fonts css for a hub's typeface (no-op for bundled families). */
export function useHubTypeface(typeface: string | null | undefined): void {
  useEffect(() => {
    const def = typefaceDef(typeface)
    if (def.google) injectFontLink(`hub-font-${def.key}`, [def.google])
  }, [typeface])
}

/** Load every pickable family so the Brand panel samples render in-family. */
export function useHubTypefacePreviews(): void {
  useEffect(() => {
    const families = HUB_TYPEFACES.flatMap((f) => (f.google ? [f.google] : []))
    injectFontLink('hub-font-previews', families)
  }, [])
}
