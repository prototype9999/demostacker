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
  stop: () => Promise<Blob>
  /** Resolves if the user stops sharing from the browser UI. */
  stream: MediaStream
}

/**
 * Prompt the user to pick a screen/window and start recording.
 * Returns a controller whose `stop()` resolves with the recorded WebM blob.
 */
export async function startScreenRecording(): Promise<ScreenRecording> {
  if (!isScreenRecordingSupported()) {
    throw new Error('Screen recording is not supported in this browser. Try desktop Chrome or Edge.')
  }

  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 30 },
    audio: false,
  })

  const mimeType = pickMimeType()
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  const chunks: BlobPart[] = []
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data)
  }
  recorder.start()

  const stop = () =>
    new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        resolve(new Blob(chunks, { type: mimeType ?? 'video/webm' }))
      }
      if (recorder.state !== 'inactive') recorder.stop()
      else resolve(new Blob(chunks, { type: mimeType ?? 'video/webm' }))
    })

  return { stop, stream }
}
