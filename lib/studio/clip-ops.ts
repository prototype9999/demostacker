// Pure clip-editing math for the Video Mix editor: trim, split and cut a clip
// step while keeping its timed elements/callouts consistent. No React, no I/O —
// callers (timeline drag handlers, toolbar actions) apply the returned steps.

import type { DemoStep, StepElement, VideoCallout } from './types'

/** Playback-speed presets shared by the clip panel and the timeline toolbar. */
export const SPEEDS = [0.5, 1, 1.5, 2, 4]

/** A clip can never be trimmed/split below this length (seconds). */
export const MIN_CLIP_LEN = 0.5
/** Minimum visible window for a timed element/callout (matches the pill drag). */
export const MIN_EL_DUR = 0.3

const r1 = (n: number) => Math.round(n * 10) / 10
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// ── time helpers shared by the Video Mix editor & timeline ──────────────────
/** Format seconds as m:ss (whole seconds). */
export function fmt(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Parse "m:ss" (or plain seconds) back into seconds. */
export function parse(v: string): number {
  const parts = v.split(':').map((n) => parseInt(n, 10) || 0)
  return parts.length === 2 ? parts[0] * 60 + parts[1] : parts[0]
}

/** Played length of a step: trimmed clip range, or hold time for a still. */
export function clipLen(step: DemoStep): number {
  const c = step.clip
  if (step.media_kind === 'still') return c?.hold ?? 3
  return Math.max(1, (c?.out ?? 30) - (c?.in ?? 0))
}

/** Effective trim range of a clip, mirroring `clipLen`'s fallbacks. */
function clipRange(step: DemoStep): { in: number; out: number } {
  return { in: step.clip?.in ?? 0, out: step.clip?.out ?? 30 }
}

/** Shift a timed element's window by `-delta` and clamp it into `[0, newLen]`.
 *  Untimed elements pass through unchanged; windows pushed outside the clip are
 *  clamped (never dropped) so a trim can't silently destroy user content. */
function shiftElement(el: StepElement, delta: number, newLen: number): StepElement {
  if (el.at == null && el.duration == null) return el
  const at = clamp(r1((el.at ?? 0) - delta), 0, Math.max(0, r1(newLen - MIN_EL_DUR)))
  const duration = el.duration == null ? undefined : clamp(r1(el.duration), MIN_EL_DUR, Math.max(MIN_EL_DUR, r1(newLen - at)))
  return { ...el, at, duration }
}

function shiftCallout(c: VideoCallout, delta: number, newLen: number): VideoCallout {
  const at = clamp(r1(c.at - delta), 0, Math.max(0, r1(newLen - MIN_EL_DUR)))
  const duration = clamp(r1(c.duration), MIN_EL_DUR, Math.max(MIN_EL_DUR, r1(newLen - at)))
  return { ...c, at, duration }
}

/**
 * Move the clip's in-point to `newIn` (absolute source seconds). Timed windows
 * are shifted so they stay glued to the same source moment.
 */
export function trimClipIn(step: DemoStep, newIn: number): DemoStep {
  if (!step.clip) return step
  const { in: oldIn, out } = clipRange(step)
  const nIn = r1(clamp(newIn, 0, out - MIN_CLIP_LEN))
  const delta = nIn - oldIn
  const newLen = out - nIn
  return {
    ...step,
    clip: { ...step.clip, in: nIn },
    hotspots: step.hotspots.map((el) => shiftElement(el, delta, newLen)),
    callouts: step.callouts?.map((c) => shiftCallout(c, delta, newLen)),
  }
}

/**
 * Move the clip's out-point to `newOut` (absolute source seconds). Timed windows
 * keep their offsets and are clamped into the shortened clip.
 */
export function trimClipOut(step: DemoStep, newOut: number): DemoStep {
  if (!step.clip) return step
  const { in: inT } = clipRange(step)
  const nOut = r1(Math.max(inT + MIN_CLIP_LEN, newOut))
  const newLen = nOut - inT
  return {
    ...step,
    clip: { ...step.clip, out: nOut },
    hotspots: step.hotspots.map((el) => shiftElement(el, 0, newLen)),
    callouts: step.callouts?.map((c) => shiftCallout(c, 0, newLen)),
  }
}

/** Keep only `[absA, absB]` of the clip (the "trim to selection" action). */
export function trimClipToRange(step: DemoStep, absA: number, absB: number): DemoStep | null {
  if (!step.clip || absB - absA < MIN_CLIP_LEN) return null
  return trimClipOut(trimClipIn(step, absA), absB)
}

/**
 * Split a clip step at `absT` (absolute source seconds) into two steps. Returns
 * `null` when either half would be shorter than {@link MIN_CLIP_LEN}.
 *
 * The left half keeps the step's identity (id, title, thumbnail); the right gets
 * a fresh id and a cleared title (it falls back to "Step N" in the UI) — the
 * caller is expected to regenerate its thumbnail asynchronously. Timed elements
 * go to the half where their window starts (offsets rebased, durations clamped);
 * untimed elements are duplicated onto both halves.
 */
export function splitClipStep(step: DemoStep, absT: number): { left: DemoStep; right: DemoStep } | null {
  if (!step.clip?.src) return null
  const { in: inT, out } = clipRange(step)
  const p = r1(absT - inT) // split point, relative to the trimmed clip
  if (p < MIN_CLIP_LEN || out - (inT + p) < MIN_CLIP_LEN) return null
  const splitAbs = r1(inT + p)
  const leftLen = p
  const rightLen = r1(out - splitAbs)

  const leftEls: StepElement[] = []
  const rightEls: StepElement[] = []
  for (const el of step.hotspots) {
    if (el.at == null && el.duration == null) {
      leftEls.push(el)
      rightEls.push({ ...el, id: crypto.randomUUID() })
    } else if ((el.at ?? 0) < p) {
      const at = el.at ?? 0
      leftEls.push({
        ...el,
        duration: el.duration == null ? undefined : r1(clamp(el.duration, MIN_EL_DUR, Math.max(MIN_EL_DUR, leftLen - at))),
      })
    } else {
      rightEls.push(shiftElement(el, p, rightLen))
    }
  }

  const leftCos: VideoCallout[] = []
  const rightCos: VideoCallout[] = []
  for (const c of step.callouts ?? []) {
    if (c.at < p) {
      leftCos.push({ ...c, duration: r1(clamp(c.duration, MIN_EL_DUR, Math.max(MIN_EL_DUR, leftLen - c.at))) })
    } else {
      rightCos.push(shiftCallout(c, p, rightLen))
    }
  }

  const left: DemoStep = { ...step, clip: { ...step.clip, out: splitAbs }, hotspots: leftEls, callouts: leftCos }
  const right: DemoStep = {
    ...step,
    id: crypto.randomUUID(),
    title: undefined,
    caption: undefined,
    clip: { ...step.clip, in: splitAbs },
    hotspots: rightEls,
    callouts: rightCos,
  }
  return { left, right }
}

/**
 * Remove `[absA, absB]` from the clip. A range touching the clip's start or end
 * degrades to a plain trim (one step); an interior range splits the step into a
 * before + after pair (timed content inside the cut is dropped with it). Returns
 * `null` when the range is degenerate or spans the whole clip — deleting the
 * entire clip is the caller's "delete step" action, not a cut.
 */
export function cutClipRange(step: DemoStep, absA: number, absB: number): DemoStep[] | null {
  if (!step.clip) return null
  const { in: inT, out } = clipRange(step)
  const a = Math.max(inT, Math.min(absA, absB))
  const b = Math.min(out, Math.max(absA, absB))
  if (b - a < 0.2) return null
  const touchesStart = a <= inT + 0.1
  const touchesEnd = b >= out - 0.1
  if (touchesStart && touchesEnd) return null
  if (touchesStart) return [trimClipIn(step, b)]
  if (touchesEnd) return [trimClipOut(step, a)]
  const first = splitClipStep(step, a)
  if (!first) return null
  const second = splitClipStep(first.right, b)
  if (!second) return null
  return [first.left, second.right]
}
