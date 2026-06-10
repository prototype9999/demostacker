import type { DemoEvent } from './types'

// Turns an event name into a URL-friendly slug, e.g. "Acme Summit 2026" →
// "acme-summit-2026". Shared by the studio (builds the Booth Mode URL) and the
// hub (resolves the ?event= param) so both sides agree on the slug.
export function eventSlug(name: string): string {
  return name.toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

// Booth Mode target: the hub on the current origin, scoped to an event.
export function boothUrl(origin: string, event: DemoEvent): string {
  const slug = eventSlug(event.name)
  return slug ? `${origin}/hub/?event=${encodeURIComponent(slug)}` : `${origin}/hub/`
}

// Which event the hub shows: URL slug first, then saved activeEventId, then first.
export function resolveEvent(
  events: DemoEvent[], slug: string | null, activeEventId: string
): DemoEvent | undefined {
  if (slug) {
    const match = events.find((e) => eventSlug(e.name) === slug)
    if (match) return match
  }
  return events.find((e) => e.id === activeEventId) ?? events[0]
}
