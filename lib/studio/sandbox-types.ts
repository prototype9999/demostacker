// Sandbox Mode (beta) data model. Mirrors the sandbox_screens / sandbox_linkmaps /
// sandbox_events tables (migration 20260629000001_sandbox_storage.sql).
//
// A sandbox demo (demo_type = 'sandbox') is a set of self-contained HTML clones of
// captured pages. The HTML lives in Storage; each screen row carries its public URL
// plus per-element text overrides. A single linkmap per demo wires click→screen.

/** Per-element text overrides for one screen: { cssSelector: newTextContent }. */
export type Edits = Record<string, string>

/** Click→screen wiring for a whole demo: { screenId: { cssSelector: targetScreenId } }. */
export type LinkMap = Record<string, Record<string, string>>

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
