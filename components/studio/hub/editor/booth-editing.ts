import type { BoothButton } from '@/lib/studio/hub-types'
import type { InlineEditingApi } from './InlineText'

/**
 * Inline-editing API for the booth landing canvas — the CTA row's add /
 * remove / reorder / rename / retarget operations, layered on the same
 * text-slot API the collection canvas uses. Lives in its own module so
 * LandingScreen and BoothExperienceView can share the type without
 * importing each other.
 */
export interface BoothEditing extends InlineEditingApi {
  /** Unfiltered content.buttons — the editor shows even blank/broken ones. */
  boothButtons: BoothButton[]
  /** The owner's active Stack hubs — the 'hub' button targets. */
  boothStacks: { id: string; name: string }[]
  /** Whether the organization has the ROI Calculator feature. */
  canRoi: boolean
  addBoothButton: (kind: 'hub' | 'roi' | 'url') => void
  removeBoothButton: (id: string) => void
  moveBoothButton: (id: string, dir: -1 | 1) => void
  commitBoothButtonLabel: (id: string, label: string) => void
  /** 'hub:<stackId>' | 'roi' | 'url' — same semantics as the Landing panel's
   *  target select (clears the irrelevant field, auto-fills a blank label). */
  setBoothButtonTarget: (id: string, value: string) => void
  setBoothButtonUrl: (id: string, url: string) => void
}
