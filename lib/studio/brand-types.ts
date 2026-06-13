// Reusable org-level brand profile for personalized share landing pages.
// Mirrors the `brand_profiles` table (20260613000002_brand_profiles.sql).

export interface BrandProfile {
  id: string
  organization_id: string
  name: string
  logo_url?: string | null
  primary_color: string
  header_color: string
  welcome_headline?: string | null
  welcome_body?: string | null
  cta_label?: string | null
  cta_url?: string | null
  booking_url?: string | null
  /** When true, visible (read-only) to the creator's org-mates. */
  shared: boolean
  created_by?: string | null
  created_at: string
  updated_at: string
}

/** The subset frozen into `shares.brand_snapshot` and read by the recipient page. */
export interface BrandSnapshot {
  logo_url?: string | null
  primary_color?: string | null
  header_color?: string | null
  welcome_headline?: string | null
  welcome_body?: string | null
  cta_label?: string | null
  cta_url?: string | null
  booking_url?: string | null
}

export function toBrandSnapshot(b: BrandProfile): BrandSnapshot {
  return {
    logo_url: b.logo_url ?? null,
    primary_color: b.primary_color,
    header_color: b.header_color,
    welcome_headline: b.welcome_headline ?? null,
    welcome_body: b.welcome_body ?? null,
    cta_label: b.cta_label ?? null,
    cta_url: b.cta_url ?? null,
    booking_url: b.booking_url ?? null,
  }
}
