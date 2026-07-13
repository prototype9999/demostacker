'use client'

import { useState } from 'react'
import { StarIcon } from './asset-visuals'

/**
 * The "Used it in a deal? Rate it" 5-star input. Hover previews the value,
 * click commits (parent handles the optimistic write). `value` is the
 * caller's existing rating so re-opening shows their stars filled.
 */
export default function StarRatingInput({
  value,
  disabled,
  disabledTitle,
  onRate,
}: {
  value: number | null
  disabled?: boolean
  disabledTitle?: string
  onRate: (stars: number) => void
}) {
  const [hover, setHover] = useState(0)
  const shown = hover || value || 0

  return (
    <span
      className="inline-flex gap-0.5"
      role="radiogroup"
      title={disabled ? disabledTitle : undefined}
      onMouseLeave={() => setHover(0)}
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n}/5`}
          disabled={disabled}
          onMouseEnter={() => !disabled && setHover(n)}
          onFocus={() => !disabled && setHover(n)}
          onClick={() => onRate(n)}
          className="p-0 bg-transparent border-0"
          style={{
            color: n <= shown ? '#FA7A05' : 'var(--text-dim)',
            cursor: disabled ? 'default' : 'pointer',
            lineHeight: 0,
          }}
        >
          <StarIcon size={14} />
        </button>
      ))}
    </span>
  )
}
