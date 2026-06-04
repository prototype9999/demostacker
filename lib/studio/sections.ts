import type { DemoStep, SectionMeta } from './types'

// Sections are editor-only metadata. The single ordered `steps[]` array stays the
// source of truth (its order becomes `position` on save), so grouping is derived
// and the array is kept "reflowed" — all steps of section[0] before section[1],
// etc., with ungrouped steps last — so the visual order always matches `position`.

/** Rank a step's section for ordering; unknown/undefined sections sort last. */
export function sectionRank(sectionId: string | undefined, sections: SectionMeta[]): number {
  if (!sectionId) return sections.length
  const i = sections.findIndex((s) => s.id === sectionId)
  return i === -1 ? sections.length : i
}

/** Stable-sort steps so array order matches the grouped visual order. */
export function reflowSteps(steps: DemoStep[], sections: SectionMeta[]): DemoStep[] {
  return steps
    .map((step, index) => ({ step, index }))
    .sort((a, b) => {
      const ra = sectionRank(a.step.section_id, sections)
      const rb = sectionRank(b.step.section_id, sections)
      return ra !== rb ? ra - rb : a.index - b.index
    })
    .map(({ step }) => step)
}

export interface StepGroup {
  /** null = the "Ungrouped" bucket. */
  section: SectionMeta | null
  /** Steps in this group, each with its index into the global ordered array. */
  items: { step: DemoStep; index: number }[]
}

/** Derive the grouped view for the rail: sections in order, ungrouped last. */
export function groupSteps(steps: DemoStep[], sections: SectionMeta[]): StepGroup[] {
  const withIndex = steps.map((step, index) => ({ step, index }))
  const groups: StepGroup[] = sections.map((section) => ({
    section,
    items: withIndex.filter((it) => it.step.section_id === section.id),
  }))
  const sectionIds = new Set(sections.map((s) => s.id))
  const ungrouped = withIndex.filter(
    (it) => !it.step.section_id || !sectionIds.has(it.step.section_id),
  )
  if (ungrouped.length) groups.push({ section: null, items: ungrouped })
  return groups
}
