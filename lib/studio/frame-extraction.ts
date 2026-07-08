import type { DraftFrame } from './types'

// Client-side frame extraction from a recorded/uploaded video, using a hidden
// <video> + <canvas>. No backend involved. Only works for same-origin / own-bucket
// media (cross-origin sources taint the canvas and toBlob() will throw).

function genId(): string {
  return Math.random().toString(36).slice(2, 10)
}

/**
 * Load a video Blob/URL into a detached <video> element and ensure its duration
 * is known. MediaRecorder WebM often reports duration === Infinity until the
 * playhead is forced to the end, so we work around that here.
 */
async function loadVideo(src: Blob | string): Promise<{ video: HTMLVideoElement; revoke: () => void }> {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src)
  const revoke = () => {
    if (typeof src !== 'string') URL.revokeObjectURL(url)
  }

  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.crossOrigin = 'anonymous'
  video.src = url

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve()
    video.onerror = () => reject(new Error('Could not load video for frame extraction.'))
  })

  // Force duration to materialize when it's Infinity (WebM-from-MediaRecorder quirk).
  if (!isFinite(video.duration) || video.duration === 0) {
    await new Promise<void>((resolve) => {
      const onUpdate = () => {
        if (isFinite(video.duration)) {
          video.removeEventListener('durationchange', onUpdate)
          video.currentTime = 0
          resolve()
        }
      }
      video.addEventListener('durationchange', onUpdate)
      video.currentTime = 1e9
      // Safety timeout so we never hang forever.
      setTimeout(() => {
        video.removeEventListener('durationchange', onUpdate)
        resolve()
      }, 2000)
    })
  }

  return { video, revoke }
}

function seek(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked)
      resolve()
    }
    video.addEventListener('seeked', onSeeked)
    video.currentTime = Math.min(time, Math.max(0, (video.duration || time) - 0.05))
  })
}

function grab(video: HTMLVideoElement): Promise<DraftFrame> {
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context unavailable.')
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => {
    // PNG (lossless) keeps UI text and thin lines crisp — JPEG artifacts were a
    // big part of the old "blurry capture" problem.
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('Failed to extract frame (canvas may be tainted by a cross-origin source).'))
        resolve({
          id: genId(),
          blob,
          objectUrl: URL.createObjectURL(blob),
          width: canvas.width,
          height: canvas.height,
          timestamp: video.currentTime,
        })
      },
      'image/png',
    )
  })
}

/**
 * Extract a small JPEG cover for a video — the Library's card thumbnail. Unlike
 * {@link grab} (full-res PNG for step screenshots), covers are downscaled and
 * lossy: they only ever render at card size. Rejects on decode failure or a
 * tainted canvas; callers treat covers as best-effort.
 */
export async function extractCoverBlob(
  src: Blob | string,
  opts: { time?: number; maxWidth?: number; quality?: number } = {},
): Promise<Blob> {
  const { maxWidth = 640, quality = 0.82 } = opts
  const { video, revoke } = await loadVideo(src)
  try {
    const duration = isFinite(video.duration) ? video.duration : 0
    await seek(video, opts.time ?? Math.min(1, duration / 4))
    if (!video.videoWidth || !video.videoHeight) throw new Error('Video has no visible frames.')
    const scale = Math.min(1, maxWidth / video.videoWidth)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context unavailable.')
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Failed to extract cover (canvas may be tainted).'))),
        'image/jpeg',
        quality,
      )
    })
  } finally {
    revoke()
  }
}

/** Probe a video's duration (seconds) and pixel dimensions without extracting a frame. */
export async function probeVideo(src: Blob | string): Promise<{ duration: number; width: number; height: number }> {
  const { video, revoke } = await loadVideo(src)
  try {
    return {
      duration: isFinite(video.duration) ? video.duration : 0,
      width: video.videoWidth,
      height: video.videoHeight,
    }
  } finally {
    revoke()
  }
}

/** Extract a single frame at a given timestamp (seconds). */
export async function extractFrameAt(src: Blob | string, time: number): Promise<DraftFrame> {
  const { video, revoke } = await loadVideo(src)
  try {
    await seek(video, time)
    return await grab(video)
  } finally {
    revoke()
  }
}

export interface AutoSampleOptions {
  /** Seconds between sampled frames. */
  interval?: number
  /** Drop frames whose mean pixel delta vs. the previous kept frame is below this (0..1). */
  sceneThreshold?: number
  /** Hard cap on number of frames returned. */
  maxFrames?: number
}

/**
 * Walk the video at a fixed interval, keeping frames that differ enough from the
 * previously kept frame (cheap 32×32 mean-absolute-difference scene detection).
 */
export async function autoSampleFrames(
  src: Blob | string,
  opts: AutoSampleOptions = {},
): Promise<DraftFrame[]> {
  const { interval = 1.5, sceneThreshold = 0.04, maxFrames = 30 } = opts
  const { video, revoke } = await loadVideo(src)
  const frames: DraftFrame[] = []

  // Tiny canvas for diffing.
  const small = document.createElement('canvas')
  small.width = 32
  small.height = 32
  const sctx = small.getContext('2d', { willReadFrequently: true })!
  let prev: Uint8ClampedArray | null = null

  const sample = (): Uint8ClampedArray => {
    sctx.drawImage(video, 0, 0, 32, 32)
    return sctx.getImageData(0, 0, 32, 32).data
  }
  const meanDiff = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => {
    let sum = 0
    for (let i = 0; i < a.length; i += 4) {
      sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
    }
    return sum / (a.length * 0.75 * 255)
  }

  try {
    const duration = isFinite(video.duration) ? video.duration : interval
    for (let t = 0; t < duration && frames.length < maxFrames; t += interval) {
      await seek(video, t)
      const current = sample()
      if (!prev || meanDiff(prev, current) >= sceneThreshold) {
        frames.push(await grab(video))
        prev = current
      }
    }
    // Always keep at least the first frame.
    if (frames.length === 0) {
      await seek(video, 0)
      frames.push(await grab(video))
    }
    return frames
  } finally {
    revoke()
  }
}

/** Load an uploaded image File into a DraftFrame (no video involved). */
export function imageFileToFrame(file: File): Promise<DraftFrame> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () =>
      resolve({
        id: genId(),
        blob: file,
        objectUrl,
        width: img.naturalWidth,
        height: img.naturalHeight,
      })
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Could not load image.'))
    }
    img.src = objectUrl
  })
}
