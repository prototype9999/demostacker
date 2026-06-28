// In-browser screen recording via getDisplayMedia + MediaRecorder.
// Desktop Chromium/Firefox only; produces a WebM Blob. No extension required.

export function isScreenRecordingSupported(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false
  return (
    !!navigator.mediaDevices?.getDisplayMedia &&
    typeof window.MediaRecorder !== 'undefined'
  )
}

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ]
  return candidates.find((t) => MediaRecorder.isTypeSupported(t))
}

export interface ScreenRecording {
  /** Begin encoding. Call after any pre-roll (e.g. a countdown). */
  start: () => void
  stop: () => Promise<Blob>
  /** Resolves if the user stops sharing from the browser UI. */
  stream: MediaStream
}

/**
 * Prompt the user to pick a screen/window and prepare a recorder.
 * The screen stream is acquired immediately (inside the user gesture); encoding
 * begins only when you call `start()`, so a countdown can run in between.
 * `stop()` resolves with the recorded WebM blob.
 */
export async function startScreenRecording(): Promise<ScreenRecording> {
  if (!isScreenRecordingSupported()) {
    throw new Error('Screen recording is not supported in this browser. Try desktop Chrome or Edge.')
  }

  // Request the source at native/high resolution so extracted UI frames stay
  // crisp. Capping at 1080p (the old default) was the main cause of blurry
  // screenshots; ask for up to 4K and let the browser clamp to the real size.
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 30, width: { ideal: 3840 }, height: { ideal: 2160 } },
    audio: false,
  })

  const mimeType = pickMimeType()
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  const chunks: BlobPart[] = []
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data)
  }

  const start = () => {
    if (recorder.state === 'inactive') recorder.start()
  }

  const stop = () =>
    new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        resolve(new Blob(chunks, { type: mimeType ?? 'video/webm' }))
      }
      if (recorder.state !== 'inactive') recorder.stop()
      else resolve(new Blob(chunks, { type: mimeType ?? 'video/webm' }))
    })

  return { start, stop, stream }
}
