'use client'

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { type CoverItem, itemThumbUrl } from '@/lib/studio/item-thumb'
import { kindLabel } from './hub-theme'
import { HubIcons as I } from './hub-icons'

function typeIcon(item: CoverItem, size: number): ReactNode {
  if (item.source === 'demo') return I.demo(size)
  switch (item.content_type) {
    case 'video': return I.video(size, 1.9)
    case 'image': return I.image(size)
    case 'pdf': return I.file(size)
    case 'slides': return I.slides(size)
    default: return I.globe(size)
  }
}

function hostOf(item: CoverItem): string | null {
  if (item.source !== 'external' || !item.url) return null
  try {
    return new URL(item.url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

/**
 * Item cover for content tiles: the best real thumbnail (stored cover, or a
 * YouTube/Vimeo poster derived from the URL), else a branded placeholder on
 * the hub accent (--acc/--acc-soft). Fills its positioned wrapper; overlays
 * like the kind chip or play button stay siblings.
 */
export default function ItemCover({
  item,
  iconSize = 20,
  label = false,
}: {
  item: CoverItem
  iconSize?: number
  /** Show the kind label (+ hostname for external links) on the placeholder. */
  label?: boolean
}) {
  const { t } = useTranslation()
  const src = itemThumbUrl(item)
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])

  if (src && !failed) {
    return <img className="icover-img" src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
  }

  const host = hostOf(item)
  return (
    <span className="icover">
      <span className="icover-ic">{typeIcon(item, iconSize)}</span>
      {label && <span className="icover-lb">{kindLabel(item, t)}</span>}
      {label && host && <span className="icover-host">{host}</span>}
    </span>
  )
}
