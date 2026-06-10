'use client'

/* eslint-disable @next/next/no-img-element */
import { useState, useEffect } from 'react'
import { detectContentType } from '@/lib/content-type'
import { Video } from '@/lib/types'
import { Icons } from './icons'

function vimeoId(url: string): string | null {
  const m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i)
  return m ? m[1] : null
}

function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/i)
  return m ? m[1] : null
}

const Placeholder = () => (
  <div className="item-thumb"><Icons.film size={16} /></div>
)

// A small live preview of a content item: the image itself, a Vimeo/YouTube
// poster frame, or the first frame of a direct video file. Falls back to the
// striped placeholder for offline/relative paths, unsupported types, or errors.
export function ContentThumb({ item }: { item: Video }) {
  const url = (item.url ?? '').trim()
  const [failed, setFailed] = useState(false)

  // Reset the error state when the URL changes (e.g. the user edits the field).
  useEffect(() => { setFailed(false) }, [url])

  // Only absolute URLs can be previewed here; offline/relative paths point at
  // files that don't exist in the authoring context.
  if (failed || !/^https?:\/\//i.test(url)) return <Placeholder />

  const type = detectContentType(url, item.content_type)

  if (type === 'image') {
    return <div className="item-thumb"><img src={url} alt="" loading="lazy" onError={() => setFailed(true)} /></div>
  }

  if (type === 'video') {
    const yt = youtubeId(url)
    if (yt) {
      return <div className="item-thumb"><img src={`https://img.youtube.com/vi/${yt}/mqdefault.jpg`} alt="" loading="lazy" onError={() => setFailed(true)} /></div>
    }
    const vm = vimeoId(url)
    if (vm) {
      return <div className="item-thumb"><img src={`https://vumbnail.com/${vm}.jpg`} alt="" loading="lazy" onError={() => setFailed(true)} /></div>
    }
    // Direct video file — render the first frame as the poster.
    return (
      <div className="item-thumb">
        <video src={`${url}#t=0.5`} muted playsInline preload="metadata" onError={() => setFailed(true)} />
      </div>
    )
  }

  // pdf / slides / embed — no cheap thumbnail, keep the placeholder.
  return <Placeholder />
}
