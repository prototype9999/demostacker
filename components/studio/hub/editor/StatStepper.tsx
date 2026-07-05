'use client'

/**
 * The −/+ stepper shown on a selected numeric stat value (e.g. "42%").
 * Clamps to 1..99 and preserves any suffix after the number.
 */
export default function StatStepper({
  value,
  onStep,
}: {
  value: string
  onStep: (dir: 1 | -1) => void
}) {
  return (
    <span className="estep" onClick={(e) => e.stopPropagation()}>
      <button onClick={() => onStep(-1)} aria-label="−">−</button>
      <b>{value}</b>
      <button onClick={() => onStep(1)} aria-label="+">+</button>
    </span>
  )
}

const NUMERIC_STAT = /^(\d+)(.*)$/

export function isSteppable(value: string): boolean {
  return NUMERIC_STAT.test(value.trim())
}

export function stepStatValue(value: string, dir: 1 | -1): string {
  const m = NUMERIC_STAT.exec(value.trim())
  if (!m) return value
  const n = Math.min(99, Math.max(1, parseInt(m[1], 10) + dir))
  return `${n}${m[2]}`
}
