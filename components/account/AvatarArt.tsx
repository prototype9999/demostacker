// Renders a single cartoon "buddy" avatar at the requested size — a gradient
// squircle background with dot eyes and a short arc mouth. Ported from the design
// bundle (primitives only, no hand-drawn art).
import type { AvatarBuddy } from '@/lib/avatars'

export default function AvatarArt({ av, size = 56 }: { av: AvatarBuddy; size?: number }) {
  const gid = `g-${av.id}`
  const ink = 'rgba(40,26,12,0.82)'
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={av.from} />
          <stop offset="1" stopColor={av.to} />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="100" height="100" rx="34" fill={`url(#${gid})`} />
      {av.cheeks && (
        <g fill="#fff" opacity="0.32">
          <circle cx="31" cy="63" r="7" />
          <circle cx="69" cy="63" r="7" />
        </g>
      )}
      <g fill={ink} stroke={ink} strokeWidth="5" strokeLinecap="round">
        {/* eyes */}
        {av.face === 'wink' ? (
          <>
            <circle cx="37" cy="44" r="5" stroke="none" />
            <path d="M58 44 q5 -5 10 0" fill="none" />
          </>
        ) : av.face === 'cool' ? (
          <>
            <rect x="30" y="40" width="16" height="7" rx="3.5" stroke="none" />
            <rect x="54" y="40" width="16" height="7" rx="3.5" stroke="none" />
          </>
        ) : av.face === 'happy' ? (
          <>
            <path d="M32 46 q5 -7 10 0" fill="none" />
            <path d="M58 46 q5 -7 10 0" fill="none" />
          </>
        ) : (
          <>
            <circle cx="37" cy="44" r="5" stroke="none" />
            <circle cx="63" cy="44" r="5" stroke="none" />
          </>
        )}
        {/* mouth */}
        {av.face === 'surprise' ? (
          <circle cx="50" cy="64" r="7" fill="none" />
        ) : av.face === 'cool' ? (
          <path d="M40 64 q10 8 20 0" fill="none" />
        ) : (
          <path d="M38 62 q12 12 24 0" fill="none" />
        )}
      </g>
    </svg>
  )
}
