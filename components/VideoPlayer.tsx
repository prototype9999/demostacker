'use client'

import { useEffect, useState } from 'react'

interface Props {
  url: string
  playing: boolean
  loop: boolean
  onPause: () => void
  onPlay: () => void
  onEnded: () => void
}

type ReactPlayerComponent = React.ComponentType<{
  url: string
  playing?: boolean
  loop?: boolean
  controls?: boolean
  width?: string | number
  height?: string | number
  style?: React.CSSProperties
  onPause?: () => void
  onPlay?: () => void
  onEnded?: () => void
}>

export default function VideoPlayer({ url, playing, loop, onPause, onPlay, onEnded }: Props) {
  const [Player, setPlayer] = useState<ReactPlayerComponent | null>(null)

  // SSR-safe dynamic import
  useEffect(() => {
    import('react-player').then((mod) => {
      setPlayer(() => mod.default as unknown as ReactPlayerComponent)
    })
  }, [])

  if (!Player) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-black">
        <div className="text-white/40 text-sm">Loading player…</div>
      </div>
    )
  }

  return (
    <div className="w-full h-full">
      <Player
        url={url}
        playing={playing}
        loop={loop}
        controls
        width="100%"
        height="100%"
        onPause={onPause}
        onPlay={onPlay}
        onEnded={onEnded}
        style={{ backgroundColor: '#000' }}
      />
    </div>
  )
}
