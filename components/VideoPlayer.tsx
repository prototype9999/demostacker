'use client'

import dynamic from 'next/dynamic'

const ReactPlayer = dynamic(() => import('react-player'), { ssr: false })

interface Props {
  url: string
  playing: boolean
  loop: boolean
  onPause: () => void
  onPlay: () => void
  onEnded: () => void
}

export default function VideoPlayer({ url, playing, loop, onPause, onPlay, onEnded }: Props) {
  return (
    <div className="w-full h-full">
      <ReactPlayer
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
