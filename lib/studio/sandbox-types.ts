// Sandbox Mode (beta) data model. Mirrors the sandbox_screens / sandbox_linkmaps /
// sandbox_events tables (migration 20260629000001_sandbox_storage.sql).
//
// A sandbox demo (demo_type = 'sandbox') is a set of self-contained HTML clones of
// captured pages. The HTML lives in Storage; each screen row carries its public URL
// plus per-element text overrides. A single linkmap per demo wires click→screen.

/** Per-element text overrides for one screen: { cssSelector: newTextContent }. */
export type Edits = Record<string, string>

/**
 * What clicking a wired element does. `overlay` opens the target screen as a
 * dismissible panel over the current one (dropdown/popover feel); `navigate` swaps
 * to it. The author wires these in the editor's Interactions mode.
 */
export interface Interaction {
  type: 'overlay' | 'navigate'
  target: string // target screen id
}

/**
 * On disk a wired value may be a bare target screen id (legacy "Link" entries) or a
 * typed Interaction. Normalize with `asInteraction` before use.
 */
export type StoredInteraction = string | Interaction

/** Click→behavior wiring for a whole demo: { screenId: { cssSelector: StoredInteraction } }. */
export type InteractionMap = Record<string, Record<string, StoredInteraction>>

/** Back-compat alias — the jsonb column/shape is unchanged. */
export type LinkMap = InteractionMap

/** Coerce a stored value (legacy string or typed) into an Interaction. */
export function asInteraction(value: StoredInteraction): Interaction {
  return typeof value === 'string' ? { type: 'navigate', target: value } : value
}

/** One captured page. */
export interface SandboxScreen {
  id: string
  demo_id: string
  label: string
  /** Public Storage URL of the self-contained HTML. */
  html_url: string
  position: number
  /** Original captured URL, for context in the editor. */
  base_url?: string
  edits: Edits
  captured_at?: string
  created_at?: string
}

/** One row per demo holding the click→screen map. */
export interface SandboxLinkmap {
  demo_id: string
  map: LinkMap
}

/** A viewer interaction recorded by the public player (best-effort analytics). */
export interface SandboxEvent {
  demo_id: string
  screen_id?: string | null
  session_id?: string | null
  selector?: string | null
  occurred_at?: string
}
