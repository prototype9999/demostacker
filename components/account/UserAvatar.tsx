// Single source of truth for rendering a user's avatar from its descriptor.
// Renders the inner content only (fills its parent) — the parent container owns
// the shape (border-radius / overflow) and any gradient backing for initials.
// Used by the profile card, the photo-change modal, the buddy gallery and the Banner.
import { AVATARS, type AvatarDescriptor } from '@/lib/avatars'
import AvatarArt from './AvatarArt'

export default function UserAvatar({
  avatar,
  initials,
  size,
}: {
  avatar: AvatarDescriptor | null
  initials: string
  size: number
}) {
  if (avatar?.type === 'photo') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatar.url}
        alt=""
        style={{ width: size, height: size, objectFit: 'cover', display: 'block' }}
      />
    )
  }
  if (avatar?.type === 'art') {
    const av = AVATARS.find((a) => a.id === avatar.id) ?? AVATARS[0]
    return <AvatarArt av={av} size={size} />
  }
  return (
    <span className="ph-initials" style={{ fontSize: Math.round(size * 0.4) }}>
      {initials}
    </span>
  )
}
