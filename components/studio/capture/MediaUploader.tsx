'use client'

import { useRef, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { imageFileToFrame } from '@/lib/studio/frame-extraction'
import type { DraftFrame } from '@/lib/studio/types'

// Lets the user supply existing media: a video file (handed off for frame
// extraction) or one/more image files (turned directly into draft frames).
export default function MediaUploader({
  onVideo,
  onImages,
}: {
  onVideo: (blob: Blob) => void
  onImages: (frames: DraftFrame[]) => void
}) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return
      const arr = Array.from(files)
      const video = arr.find((f) => f.type.startsWith('video/'))
      if (video) {
        onVideo(video)
        return
      }
      const images = arr.filter((f) => f.type.startsWith('image/'))
      if (images.length) {
        const frames = await Promise.all(images.map(imageFileToFrame))
        onImages(frames)
      }
    },
    [onVideo, onImages],
  )

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="video/*,image/*"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />
      <button
        onClick={() => inputRef.current?.click()}
        className="px-5 py-2.5 rounded-lg text-sm font-semibold"
        style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
      >
        ⬆ {t('studio.uploadMedia')}
      </button>
    </div>
  )
}
