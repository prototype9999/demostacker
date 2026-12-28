// Pure clip-editing math for the Video Mix editor: trim, split and per-segment
// speed/zoom for a clip step, keeping its timed elements/callouts consistent.
// No React, no I/O — callers (timeline drag handlers, toolbar actions) apply
// the returned steps.
//
// Segment model: a clip plays an ordered list of `ClipSegment` sub-ranges of
// the source recording (see types.ts). Gaps between segments are deleted
// material that playback seeks over. Two time domains matter here:
//   - SOURCE seconds: absolute position in the recording (`clip.in/out`,
//     `segment.start/end`, the timeline's x-axis).
//   - PLAYED seconds: time within the step as the viewer experiences ordering
//     (gaps excluded, speed ignored). Element/callout `at`/`duration` live in
//     this domain, as does the editor/player playhead (`current`/`clipT`).
// `sourceToPlayed`/`playedToSource` convert between the two.

import type { ClipSegment, DemoStep, StepElement, VideoCallout, ZoomRegion } from './types'

/** Playback-speed presets shared by the clip panel and the timeline toolbar. */
export const SPEEDS = [0.5, 1, 1.5, 2, 4]

/** A clip segment can never be trimmed/split below this length (seconds). */
export const MIN_CLIP_LEN = 0.5
/** Minimum visible window for a timed element/callout (matches the pill drag). */
export const MIN_EL_DUR = 0.3

/** Stable id of the implicit whole-clip segment synthesized for legacy clips.
 *  Ids are only unique per step, so a constant keeps selection stable across
 *  materialize/collapse cycles. */
export const WHOLE_SEGMENT_ID = 'whole'

const r1 = (n: number) => Math.round(n * 10) / 10
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// ── time helpers shared by the Video Mix editor & timeline ──────────────────
/** Format seconds as m:ss (whole seconds). */
export function fmt(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * Parse a typed time back into seconds.
 * Accepts `m:ss`, `mm:ss`, plain seconds (`14` → 14s, not 1:24), and
 * incomplete drafts such as `0:` while the field is being edited.
 */
export function parse(v: string): number {
  const raw = v.trim()
  if (!raw) return 0
  if (raw.includes(':')) {
    const [mPart, sPart = ''] = raw.split(':')
    const minutes = parseInt(mPart, 10)
    const seconds = sPart === '' ? 0 : parseInt(sPart, 10)
    const m = Number.isFinite(minutes) ? minutes : 0
    const s = Number.isFinite(seconds) ? seconds : 0
    return Math.max(0, m * 60 + s)
  }
  const seconds = parseInt(raw, 10)
  return Number.isFinite(seconds) ? Math.max(0, seconds) : 0
}

/** Effective trim range of a clip, mirroring the legacy fallbacks. */
function clipRange(step: DemoStep): { in: number; out: number } {
  return { in: step.clip?.in ?? 0, out: step.clip?.out ?? 30 }
}

// ── segment accessors ────────────────────────────────────────────────────────
/**
 * The step's segments, normalized: legacy clips (no `segments` key) yield the
 * implicit whole-clip segment. This is the ONLY way components should read
 * segments — never touch `clip.segments` directly.
 */
export function segmentsOf(step: DemoStep): ClipSegment[] {
  const segs = step.clip?.segments
  if (segs && segs.length > 0) return segs
  const { in: inT, out } = clipRange(step)
  return [{ id: WHOLE_SEGMENT_ID, start: inT, end: out }]
}

/** Effective playback speed of a segment (falls back to the clip default). */
export function segmentSpeed(step: DemoStep, seg: ClipSegment | null | undefined): number {
  return seg?.speed ?? step.clip?.speed ?? 1
}

/** Played length of a step: total segment time (speed ignored), or hold for a still. */
export function clipLen(step: DemoStep): number {
  const c = step.clip
  if (step.media_kind === 'still') return c?.hold ?? 3
  return Math.max(MIN_CLIP_LEN, r1(segmentsOf(step).reduce((s, seg) => s + (seg.end - seg.start), 0)))
}

/** Wall-clock length of a step as the viewer experiences it (speed-aware). */
export function wallLen(step: DemoStep): number {
  const c = step.clip
  if (step.media_kind === 'still') return c?.hold ?? 3
  return Math.max(0.1, segmentsOf(step).reduce((s, seg) => s + (seg.end - seg.start) / segmentSpeed(step, seg), 0))
}

/** Wall-clock seconds left in a clip from a played-domain playhead
 *  (speed- and gap-aware). Used to re-arm auto-advance after a pause. */
export function wallRemainingAt(step: DemoStep, playedT: number): number {
  let playedStart = 0
  let wall = 0
  for (const seg of segmentsOf(step)) {
    const len = seg.end - seg.start
    const consumed = clamp(playedT - playedStart, 0, len)
    wall += (len - consumed) / segmentSpeed(step, seg)
    playedStart += len
  }
  return wall
}

/** Source seconds → played seconds. Source time inside a gap (or before the
 *  first segment) maps to the played position of the gap, i.e. where the cut
 *  content used to sit. */
export function sourceToPlayed(step: DemoStep, absT: number): number {
  let played = 0
  for (const seg of segmentsOf(step)) {
    if (absT <= seg.start) return r1(played)
    if (absT < seg.end) return r1(played + (absT - seg.start))
    played += seg.end - seg.start
  }
  return r1(played)
}

/** Played seconds → source seconds (clamped into the segment list). */
export function playedToSource(step: DemoStep, playedT: number): number {
  const segs = segmentsOf(step)
  let rem = Math.max(0, playedT)
  for (const seg of segs) {
    const len = seg.end - seg.start
    if (rem <= len) return r1(seg.start + rem)
    rem -= len
  }
  return r1(segs[segs.length - 1].end)
}

/** Segment containing an absolute source time, or null in gaps / outside. */
export function segmentAtSource(step: DemoStep, absT: number): ClipSegment | null {
  for (const seg of segmentsOf(step)) {
    if (absT >= seg.start - 1e-6 && absT < seg.end) return seg
  }
  return null
}

/** Segment containing a played time, or null at/after the end of the step. */
export function segmentAtPlayed(step: DemoStep, playedT: number): ClipSegment | null {
  return segmentAtSource(step, playedToSource(step, playedT))
}

// ── segment editing ──────────────────────────────────────────────────────────
/**
 * Rebuild the step around a new segment list: sort, round, sync `clip.in/out`
 * to the outer edges, and collapse back to the legacy shape (no `segments`
 * key) when a single full-range segment carries no zoom — its speed folds into
 * `clip.speed` so old demos never gain a `segments` key from incidental edits.
 */
function withSegments(step: DemoStep, segs: ClipSegment[]): DemoStep {
  if (!step.clip || segs.length === 0) return step
  const sorted = [...segs]
    .sort((a, b) => a.start - b.start)
    .map((s) => ({ ...s, start: r1(s.start), end: r1(s.end) }))
  const inT = sorted[0].start
  const out = sorted[sorted.length - 1].end
  if (sorted.length === 1 && !sorted[0].zoom) {
    const { segments: _drop, ...rest } = step.clip
    return { ...step, clip: { ...rest, in: inT, out, speed: sorted[0].speed ?? step.clip.speed } }
  }
  return { ...step, clip: { ...step.clip, in: inT, out, segments: sorted } }
}

/**
 * Re-anchor timed elements/callouts after a segment edit: each window edge is
 * carried from the old played timeline to the new one through its source
 * moment, so windows stay glued to the footage. Content whose source moment
 * was deleted lands clamped at the cut point — never dropped.
 */
function remapTimed(prev: DemoStep, next: DemoStep): DemoStep {
  const newLen = clipLen(next)
  const mapT = (p: number) => sourceToPlayed(next, playedToSource(prev, p))
  const hotspots = next.hotspots.map((el): StepElement => {
    if (el.at == null && el.duration == null) return el
    const at = clamp(r1(mapT(el.at ?? 0)), 0, Math.max(0, r1(newLen - MIN_EL_DUR)))
    const duration =
      el.duration == null
        ? undefined
        : clamp(r1(mapT((el.at ?? 0) + el.duration) - at), MIN_EL_DUR, Math.max(MIN_EL_DUR, r1(newLen - at)))
    return { ...el, at, duration }
  })
  const callouts = next.callouts?.map((c): VideoCallout => {
    const at = clamp(r1(mapT(c.at)), 0, Math.max(0, r1(newLen - MIN_EL_DUR)))
    const duration = clamp(r1(mapT(c.at + c.duration) - at), MIN_EL_DUR, Math.max(MIN_EL_DUR, r1(newLen - at)))
    return { ...c, at, duration }
  })
  return { ...next, hotspots, callouts }
}

/**
 * Split the segment containing `absT` (absolute source seconds) in two. Both
 * halves inherit the segment's speed/zoom, so a bare split never changes
 * playback. Returns `null` when `absT` falls in a gap or either half would be
 * shorter than {@link MIN_CLIP_LEN}.
 */
export function addSplitAt(step: DemoStep, absT: number): DemoStep | null {
  if (!step.clip?.src) return null
  const t = r1(absT)
  const segs = segmentsOf(step)
  const idx = segs.findIndex((s) => t > s.start && t < s.end)
  if (idx < 0) return null
  const seg = segs[idx]
  if (t - seg.start < MIN_CLIP_LEN || seg.end - t < MIN_CLIP_LEN) return null
  const left: ClipSegment = { ...seg, end: t }
  const right: ClipSegment = { ...seg, id: crypto.randomUUID(), start: t }
  return withSegments(step, [...segs.slice(0, idx), left, right, ...segs.slice(idx + 1)])
}

function deleteRangeInternal(step: DemoStep, absA: number, absB: number, minRange: number): DemoStep | null {
  if (!step.clip) return null
  const segs = segmentsOf(step)
  const inT = segs[0].start
  const out = segs[segs.length - 1].end
  const a = r1(clamp(Math.min(absA, absB), inT, out))
  const b = r1(clamp(Math.max(absA, absB), inT, out))
  if (b - a < minRange) return null
  const next: ClipSegment[] = []
  for (const seg of segs) {
    if (seg.end <= a || seg.start >= b) {
      next.push(seg)
      continue
    }
    // Overlapping segment: keep the remainders that stay viable; sub-minimum
    // slivers are absorbed into the cut.
    const keepLeft = a - seg.start >= MIN_CLIP_LEN
    const keepRight = seg.end - b >= MIN_CLIP_LEN
    if (keepLeft) next.push({ ...seg, end: a })
    if (keepRight) next.push({ ...seg, id: keepLeft ? crypto.randomUUID() : seg.id, start: b })
  }
  if (next.length === 0) return null
  return remapTimed(step, withSegments(step, next))
}

/**
 * Delete `[absA, absB]` (absolute source seconds) from the clip: overlapped
 * segments shrink, split or disappear and the range becomes a gap playback
 * seeks over. Timed windows after the cut shift left; windows overlapping it
 * clamp at the cut point (never dropped). Returns `null` when the range is
 * degenerate or nothing viable would remain — deleting the whole clip is the
 * caller's "delete step" decision, not a range cut.
 */
export function deleteRange(step: DemoStep, absA: number, absB: number): DemoStep | null {
  return deleteRangeInternal(step, absA, absB, 0.2)
}

/** Delete one segment (its whole range becomes a gap). `null` for the last one. */
export function deleteSegment(step: DemoStep, segId: string): DemoStep | null {
  const segs = segmentsOf(step)
  if (segs.length <= 1) return null
  const seg = segs.find((s) => s.id === segId)
  if (!seg) return null
  return deleteRangeInternal(step, seg.start, seg.end, 0)
}

/** Apply a speed/zoom patch to every segment inside `[absA, absB]`, splitting
 *  at the range edges first. Edges within `MIN_CLIP_LEN` of a segment boundary
 *  snap to it (the sliver joins the range). */
function patchRange(
  step: DemoStep,
  absA: number,
  absB: number,
  patch: { speed?: number; zoom?: ZoomRegion },
): DemoStep | null {
  if (!step.clip) return null
  const segs = segmentsOf(step)
  const inT = segs[0].start
  const out = segs[segs.length - 1].end
  const a = r1(clamp(Math.min(absA, absB), inT, out))
  const b = r1(clamp(Math.max(absA, absB), inT, out))
  if (b - a < MIN_CLIP_LEN) return null
  let cur: DemoStep = step
  for (const t of [a, b]) {
    const split = addSplitAt(cur, t) // null near edges/gaps = snap, no split
    if (split) cur = split
  }
  let patched = 0
  const next = segmentsOf(cur).map((s) => {
    const mid = (s.start + s.end) / 2
    if (mid >= a && mid <= b) {
      patched++
      return { ...s, ...patch }
    }
    return s
  })
  // A narrow range straddling a boundary can snap both edge-splits away and
  // cover no segment midpoint — report failure instead of a silent no-op.
  if (patched === 0) return null
  return withSegments(cur, next)
}

/** Give `[absA, absB]` its own playback speed (auto-splits at the edges). */
export function setRangeSpeed(step: DemoStep, absA: number, absB: number, speed: number): DemoStep | null {
  return patchRange(step, absA, absB, { speed })
}

/** Give `[absA, absB]` its own zoom region (auto-splits at the edges). */
export function setRangeZoom(step: DemoStep, absA: number, absB: number, zoom: ZoomRegion): DemoStep | null {
  return patchRange(step, absA, absB, { zoom })
}

/** Set/clear one segment's speed override. */
export function setSegmentSpeed(step: DemoStep, segId: string, speed: number | undefined): DemoStep {
  return withSegments(step, segmentsOf(step).map((s) => (s.id === segId ? { ...s, speed } : s)))
}

/** Set/clear one segment's zoom region. */
export function setSegmentZoom(step: DemoStep, segId: string, zoom: ZoomRegion | undefined): DemoStep {
  return withSegments(step, segmentsOf(step).map((s) => (s.id === segId ? { ...s, zoom } : s)))
}

/** Reset all splits: one segment spanning `[in, out]`, overrides dropped.
 *  Deleted gaps are restored, so timed windows are re-anchored too. */
export function clearSegments(step: DemoStep): DemoStep {
  if (!step.clip) return step
  const segs = segmentsOf(step)
  const next = withSegments(step, [{ id: WHOLE_SEGMENT_ID, start: segs[0].start, end: segs[segs.length - 1].end }])
  return remapTimed(step, next)
}

// ── trims (outer edges = first/last segment edges) ──────────────────────────
/**
 * Move the clip's in-point to `newIn` (absolute source seconds). Outward
 * extends the first segment into the source; inward deletes `[in, newIn]`
 * (consuming whole segments when the trim passes them). Timed windows stay
 * glued to their source moment.
 */
export function trimClipIn(step: DemoStep, newIn: number): DemoStep {
  if (!step.clip) return step
  const segs = segmentsOf(step)
  const out = segs[segs.length - 1].end
  const nIn = r1(clamp(newIn, 0, out - MIN_CLIP_LEN))
  const cur = segs[0].start
  if (nIn === cur) return step
  if (nIn < cur) {
    const next = withSegments(step, [{ ...segs[0], start: nIn }, ...segs.slice(1)])
    return remapTimed(step, next)
  }
  return deleteRangeInternal(step, cur, nIn, 0) ?? step
}

/**
 * Move the clip's out-point to `newOut` (absolute source seconds). Outward
 * extends the last segment; inward deletes `[newOut, out]`.
 */
export function trimClipOut(step: DemoStep, newOut: number): DemoStep {
  if (!step.clip) return step
  const segs = segmentsOf(step)
  const inT = segs[0].start
  const nOut = r1(Math.max(inT + MIN_CLIP_LEN, newOut))
  const cur = segs[segs.length - 1].end
  if (nOut === cur) return step
  if (nOut > cur) {
    const next = withSegments(step, [...segs.slice(0, -1), { ...segs[segs.length - 1], end: nOut }])
    return remapTimed(step, next)
  }
  return deleteRangeInternal(step, nOut, cur, 0) ?? step
}
