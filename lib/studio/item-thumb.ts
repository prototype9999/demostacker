import type { ContentType } from '@/lib/types'
import { detectContentType } from '@/lib/content-type'

// Best-available cover resolution for content items. Pure and JSX-free so lib
// code (analytics catalog) and components share the same rules.

/** Structural shape — HubItem, Video casts, and picker rows all satisfy it. */
export interface CoverItem {
  url?: string
  content_type?: ContentType
  thumbnail_url?: string
  source?: 'demo' | 'library' | 'external' | 'upload'
}

const VIDEO_FILE_EXTS = /\.(mp4|webm|ogv|ogg|mov|m4v|m3u8|mpd)(\?|#|$)/i
const VIDEO_HOSTS = /(^|\.)((youtube|youtube-nocookie)\.com|youtu\.be|vimeo\.com|wistia\.(com|net)|loom\.com|twitch\.tv|dailymotion\.com|streamable\.com|mux\.com)/i

/**
 * Whether a URL points at playable video content (direct file or a known
 * video host) rather than a generic website. Used to classify pasted external
 * links and to stop the player from iframing / react-playing the wrong thing.
 */
export function isVideoUrl(url: string): boolean {
  if (VIDEO_FILE_EXTS.test(url)) return true
  try {
    return VIDEO_HOSTS.test(new URL(url).hostname)
  } catch {
    return false
  }
}

export function vimeoId(url: string): string | null {
  const m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i)
  return m ? m[1] : null
}

export function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i)
  return m ? m[1] : null
}

/**
 * Best available cover URL for an item: stored thumbnail → YouTube/Vimeo
 * poster derived from the URL → an image is its own cover → null (callers
 * render a branded placeholder). Only absolute URLs are derivable —
 * offline/relative paths point at files that don't exist for the viewer.
 */
export function itemThumbUrl(item: CoverItem): string | null {
  if (item.thumbnail_url) return item.thumbnail_url
  const url = (item.url ?? '').trim()
  if (!/^https?:\/\//i.test(url)) return null
  const yt = youtubeId(url)
  if (yt) return `https://img.youtube.com/vi/${yt}/mqdefault.jpg`
  const vm = vimeoId(url)
  if (vm) return `https://vumbnail.com/${vm}.jpg`
  if (detectContentType(url, item.content_type) === 'image') return url
  return null
}
