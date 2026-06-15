// Predefined cartoon-style avatar gallery. Each "buddy" is built from simple
// primitives only — a gradient squircle background plus dot eyes and a short arc
// mouth — so they read as friendly characters without any hand-drawn illustration.
// Ported from the design bundle.

export type AvatarFace = 'smile' | 'happy' | 'wink' | 'surprise' | 'cool'

export interface AvatarBuddy {
  id: string
  from: string
  to: string
  face: AvatarFace
  cheeks: boolean
}

export const AVATARS: AvatarBuddy[] = [
  { id: 'tangerine', from: 'oklch(0.78 0.17 60)', to: 'oklch(0.66 0.19 35)', face: 'smile', cheeks: true },
  { id: 'orchid', from: 'oklch(0.74 0.13 320)', to: 'oklch(0.62 0.16 295)', face: 'happy', cheeks: true },
  { id: 'ocean', from: 'oklch(0.74 0.11 230)', to: 'oklch(0.62 0.14 255)', face: 'wink', cheeks: false },
  { id: 'meadow', from: 'oklch(0.76 0.14 150)', to: 'oklch(0.63 0.15 168)', face: 'smile', cheeks: false },
  { id: 'sunbeam', from: 'oklch(0.86 0.15 95)', to: 'oklch(0.74 0.16 70)', face: 'surprise', cheeks: true },
  { id: 'lagoon', from: 'oklch(0.76 0.10 195)', to: 'oklch(0.63 0.12 210)', face: 'cool', cheeks: false },
  { id: 'berry', from: 'oklch(0.72 0.15 12)', to: 'oklch(0.60 0.17 350)', face: 'happy', cheeks: true },
  { id: 'slate', from: 'oklch(0.66 0.05 265)', to: 'oklch(0.52 0.05 275)', face: 'smile', cheeks: false },
]

// How a user's avatar is stored on the profile (jsonb column `profiles.avatar`).
export type AvatarDescriptor =
  | { type: 'initials' }
  | { type: 'art'; id: string }
  | { type: 'photo'; url: string }

export const DEFAULT_AVATAR: AvatarDescriptor = { type: 'art', id: AVATARS[0].id }

// Parse the loosely-typed jsonb value into a known descriptor (or null when unset).
export function parseAvatar(raw: unknown): AvatarDescriptor | null {
  if (!raw || typeof raw !== 'object') return null
  const a = raw as Record<string, unknown>
  if (a.type === 'photo' && typeof a.url === 'string') return { type: 'photo', url: a.url }
  if (a.type === 'art' && typeof a.id === 'string') return { type: 'art', id: a.id }
  if (a.type === 'initials') return { type: 'initials' }
  return null
}
