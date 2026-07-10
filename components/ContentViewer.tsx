'use client'

import { useEffect, useState } from 'react'
import VideoPlayer from './VideoPlayer'
import { detectContentType } from '@/lib/content-type'
import { isVideoUrl } from '@/lib/studio/item-thumb'
import { Video } from '@/lib/types'

interface Props {
  item: Video
  playing: boolean
  loop: boolean
  /** Muted playback — booth/kiosk autoplay (browsers only allow muted autoplay). */
  muted?: boolean
  onPause: () => void
  onPlay: () => void
  onEnded: () => void
  /** Video playback progress as a 0..1 fraction (video items only). */
  onProgress?: (fraction: number) => void
}

/**
 * DemoStacker share links (/d, /s) support ?embed=1 to drop their own page
 * chrome. When one is embedded as content inside a player stage, request the
 * clean variant so the iframe shows only the demo.
 */
function toEmbedUrl(url: string): string {
  try {
    const parsed = new URL(url, typeof window !== 'undefined' ? window.location.origin : 'https://localhost')
    const path = parsed.pathname.replace(/\/$/, '')
    if ((path === '/d' || path === '/s') && parsed.searchParams.has('token') && !parsed.searchParams.has('embed')) {
      parsed.searchParams.set('embed', '1')
      return parsed.toString()
    }
  } catch {}
  return url
}

export default function ContentViewer({ item, playing, loop, muted = false, onPause, onPlay, onEnded, onProgress }: Props) {
  const [isOnline, setIsOnline] = useState(true)

  useEffect(() => {
    setIsOnline(navigator.onLine)
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  let type = detectContentType(item.url, item.content_type)
  // External links classified 'video' before Website typing existed: if the
  // URL is neither a video file nor a known video host, react-player would
  // show a dead black stage — render the site as an embed instead.
  if (type === 'video' && (item as { source?: string }).source === 'external' && !isVideoUrl(item.url)) {
    type = 'embed'
  }

  if (type === 'image') {
    return (
      <div className="absolute inset-0 flex items-center justify-center" style={{ background: '#000' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.url}
          alt={item.title}
          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
        />
      </div>
    )
  }

  if (type === 'pdf') {
    return (
      <div className="absolute inset-0">
        <iframe
          src={item.url}
          style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }}
          title={item.title}
        />
      </div>
    )
  }

  if (type === 'slides') {
    const embedUrl = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(item.url)}`
    return (
      <div className="absolute inset-0">
        {!isOnline && (
          <div
            className="absolute top-0 left-0 right-0 z-10 flex items-center justify-center gap-2 px-4 py-2 text-sm"
            style={{ background: '#92400e', color: '#fef3c7' }}
          >
            <span>⚠</span>
            <span>Slides require an internet connection. For offline use, export your presentation as a PDF.</span>
          </div>
        )}
        <iframe
          src={embedUrl}
          style={{ width: '100%', height: '100%', border: 'none' }}
          title={item.title}
          allow="fullscreen"
        />
      </div>
    )
  }

  if (type === 'embed') {
    return (
      <div className="absolute inset-0">
        <iframe
          src={toEmbedUrl(item.url)}
          style={{ width: '100%', height: '100%', border: 'none' }}
          title={item.title}
          allow="fullscreen"
          referrerPolicy="no-referrer"
        />
      </div>
    )
  }

  // Default: video
  return (
    <VideoPlayer
      src={item.url}
      playing={playing}
      loop={loop}
      muted={muted}
      onPause={onPause}
      onPlay={onPlay}
      onEnded={onEnded}
      onProgress={onProgress}
    />
  )
}
