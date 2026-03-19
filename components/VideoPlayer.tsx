'use client'

import dynamic from 'next/dynamic'

const ReactPlayer = dynamic(() => import('react-player'), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center bg-black">
      <div className="text-white/40 text-sm">Loading player…</div>
    </div>
  ),
})

interface Props {
  src: string
  playing: boolean
  loop: boolean
  onPause: () => void
  onPlay: () => void
  onEnded: () => void
}

export default function VideoPlayer({ src, playing, loop, onPause, onPlay, onEnded }: Props) {
  return (
    <div className="absolute inset-0">
      <ReactPlayer
        src={src}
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
