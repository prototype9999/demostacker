// Offscreen recorder for Video Mix sessions. The side panel can close and the
// service worker can suspend mid-recording, so the MediaStream + MediaRecorder
// live here — an offscreen document stays alive until background.js closes it.
//
// Offscreen documents cannot read chrome.storage, so everything (stream id, auth,
// clip plan) arrives via messages. chrome.runtime.sendMessage broadcasts to every
// extension context, so each message carries a `target` field and each side only
// handles its own:
//   background → here:  { target: 'offscreen',  type: OFFSCREEN_* }
//   here → background:  { target: 'background', type: VIDEO_* }
//
// Lifecycle: OFFSCREEN_START begins recording the tab; OFFSCREEN_GRAB_FRAME
// serves live still frames for the panel's "Capture screenshot"; OFFSCREEN_STOP
// finalises the blob, probes its real duration, extracts one poster frame per
// planned clip, and uploads everything straight to Supabase Storage with the
// user's JWT. On upload failure the blob is retained in memory so the background
// can retry with a fresh token — the recording is never discarded until stored.

const state = {
  mode: null, // 'local' (we hold the MediaRecorder) | 'relay' (panel records, we buffer)
  stream: null,
  recorder: null,
  chunks: [], // Blob parts: recorder Blobs (local) or Uint8Arrays (relay)
  mimeType: '',
  video: null, // hidden <video> playing the live stream (frame grabs need it)
  blob: null, // finalised recording, retained until upload succeeds
  assetId: null, // stable across retries so x-upsert overwrites, not duplicates
  stopped: null, // promise resolved when the recorder has flushed its last chunk
  maxTimer: 0,
  ended: false, // VIDEO_SOURCE_ENDED already sent (tab closed / max duration)
  stopInFlight: null, // OFFSCREEN_STOP single-flight (a retry must not overlap)
}

const VIDEO_UPLOAD_TIMEOUT_MS = 10 * 60 * 1000
const POSTER_UPLOAD_TIMEOUT_MS = 120000

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg?.target !== 'offscreen') return undefined
  if (msg.type === 'OFFSCREEN_START') {
    start(msg.streamId, msg.maxMs, msg.sourceType)
      .then(() => respond({ ok: true }))
      .catch((e) => respond({ ok: false, error: e.message }))
    return true
  }
  if (msg.type === 'OFFSCREEN_GRAB_FRAME') {
    grabFrame()
      .then((res) => respond(res))
      .catch((e) => respond({ ok: false, error: e.message }))
    return true
  }
  // Relay mode: desktopCapture picker stream ids are frame-bound, so the PANEL
  // (the document that showed the picker) owns the MediaRecorder and streams
  // its encoded chunks here. This document stays the durable buffer + uploader:
  // if the panel closes mid-recording, everything already relayed survives and
  // the session auto-finalises.
  if (msg.type === 'RELAY_ARM') {
    state.mode = 'relay'
    state.chunks = []
    state.blob = null
    state.assetId = null
    state.ended = false
    state.mimeType = msg.mimeType || 'video/webm'
    clearTimeout(state.maxTimer)
    if (msg.maxMs > 0) state.maxTimer = setTimeout(() => sourceEnded('max-duration'), msg.maxMs)
    respond({ ok: true })
    return false
  }
  if (msg.type === 'RELAY_CHUNK') {
    if (state.mode === 'relay' && msg.b64) state.chunks.push(b64ToBytes(msg.b64))
    respond({ ok: true }) // panel serialises on this ack to keep chunk order
    return false
  }
  if (msg.type === 'RELAY_END') {
    respond({ ok: true })
    return false
  }
  if (msg.type === 'OFFSCREEN_STOP') {
    // Ack immediately and deliver the outcome as a message: the upload can take
    // minutes, and an incoming message reliably wakes the service worker, while
    // a response channel held across a worker suspension would be lost.
    respond({ ok: true })
    if (!state.stopInFlight) {
      state.stopInFlight = stopAndUpload(msg.auth, msg.clipPlan || [])
        .then((result) => sendResult(result))
        .catch((e) => sendResult({ ok: false, error: e.message, retriable: true }))
        .finally(() => {
          state.stopInFlight = null
        })
    }
    return false
  }
  return undefined
})

function sendResult(result) {
  chrome.runtime
    .sendMessage({ target: 'background', type: 'VIDEO_INGEST_RESULT', result })
    .catch(() => {})
}

/* ---------------- recording ---------------- */

async function start(streamId, maxMs, sourceType) {
  if (state.recorder) throw new Error('Already recording')
  state.mode = 'local'
  // Non-standard `mandatory` syntax is how Chrome accepts a capture stream id.
  // 'tab' ids come from tabCapture.getMediaStreamId (silent); 'desktop' ids come
  // from the desktopCapture share-picker fallback.
  state.stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      mandatory: {
        chromeMediaSource: sourceType === 'desktop' ? 'desktop' : 'tab',
        chromeMediaSourceId: streamId,
        maxWidth: 2560,
        maxHeight: 1440,
        maxFrameRate: 30,
      },
    },
  })

  // Keep a live <video> of the stream: OFFSCREEN_GRAB_FRAME draws it to a canvas,
  // which always shows the *recorded* tab even if the user browsed elsewhere.
  state.video = document.createElement('video')
  state.video.muted = true
  state.video.srcObject = state.stream
  await state.video.play()

  state.mimeType = pickWebm()
  state.chunks = []
  state.recorder = new MediaRecorder(state.stream, {
    mimeType: state.mimeType,
    videoBitsPerSecond: 4_000_000,
  })
  state.recorder.ondataavailable = (e) => {
    if (e.data && e.data.size) state.chunks.push(e.data)
  }
  state.stopped = new Promise((resolve) => {
    state.recorder.onstop = () => resolve()
  })
  // 1s timeslice: chunks flush steadily, so a crash loses at most the last second.
  state.recorder.start(1000)

  // The user closing the recorded tab (or Chrome killing the capture) ends the
  // track — finalise locally, then hand control to background to run ingestion.
  const [track] = state.stream.getVideoTracks()
  if (track) track.onended = () => sourceEnded('tab-ended')
  if (maxMs > 0) state.maxTimer = setTimeout(() => sourceEnded('max-duration'), maxMs)
}

function sourceEnded(reason) {
  if (state.ended) return
  state.ended = true
  if (state.recorder && state.recorder.state === 'recording') state.recorder.stop()
  chrome.runtime.sendMessage({ target: 'background', type: 'VIDEO_SOURCE_ENDED', reason }).catch(() => {})
}

function pickWebm() {
  const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || 'video/webm'
}

async function grabFrame() {
  const v = state.video
  if (!v || !v.videoWidth) throw new Error('No live recording to grab from')
  const canvas = document.createElement('canvas')
  canvas.width = v.videoWidth
  canvas.height = v.videoHeight
  canvas.getContext('2d').drawImage(v, 0, 0)
  return { ok: true, dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height }
}

/* ---------------- stop + ingest ---------------- */

async function stopAndUpload(auth, clipPlan) {
  if (!auth?.token || !auth?.supabaseUrl || !auth?.userId || !auth?.demoId) {
    throw new Error('Missing credentials for upload')
  }
  await ensureStopped()
  if (!state.blob) {
    if (!state.chunks.length) throw new Error('Nothing was recorded')
    state.blob = new Blob(state.chunks, { type: state.mimeType || 'video/webm' })
    state.chunks = [] // the blob owns the data now; free the duplicate references
  }
  if (!state.assetId) state.assetId = crypto.randomUUID()

  // The background refreshes the token before handing it over, but when the
  // session itself was revoked (e.g. the user signed out of the web app) the
  // token can arrive already lapsed — and Storage reports a bad JWT as an
  // opaque 400. Fail with the actual fix; the blob is retained for the retry.
  if (auth.expiresAt && auth.expiresAt - Date.now() / 1000 <= 0) {
    throw new Error('Session expired — reconnect to DemoStacker, then try again')
  }

  const base = auth.supabaseUrl.replace(/\/$/, '')
  const headers = {
    Authorization: `Bearer ${auth.token}`,
    apikey: auth.anonKey || '',
    'x-upsert': 'true',
  }

  // Probe the real duration/dimensions — MediaRecorder WebMs report
  // duration === Infinity until seeked far past the end (same workaround as the
  // app's frame-extraction). The probe <video> is also reused for poster grabs.
  const src = URL.createObjectURL(state.blob)
  try {
    const probe = await loadProbe(src)
    const duration = probe.duration

    progress('uploading', 0)
    const videoPath = `${auth.userId}/demos/${auth.demoId}/sources/${state.assetId}.webm`
    const up = await uploadWithProgress(
      `${base}/storage/v1/object/media/${videoPath}`,
      state.blob,
      { ...headers, 'Content-Type': state.blob.type || 'video/webm' },
      (pct) => progress('uploading', pct),
      VIDEO_UPLOAD_TIMEOUT_MS,
    )
    if (up.status === 413) throw new Error('Recording too large to upload')
    if (!up.ok) throw new Error(storageError(up))

    // One poster per planned clip, grabbed at each clip's in-point. The editor
    // uses these for rail tiles and the player poster; it can regenerate them,
    // but blank tiles on first open would feel broken.
    progress('steps', 0)
    const posters = {}
    for (let i = 0; i < clipPlan.length; i++) {
      const { stepId, in: inSec } = clipPlan[i]
      try {
        const jpegBlob = await grabPosterAt(probe.video, inSec, duration)
        const posterPath = `${auth.userId}/demos/${auth.demoId}/${stepId}.jpg`
        const pu = await uploadWithProgress(
          `${base}/storage/v1/object/media/${posterPath}`,
          jpegBlob,
          { ...headers, 'Content-Type': 'image/jpeg' },
          null,
          POSTER_UPLOAD_TIMEOUT_MS,
        )
        if (pu.ok) posters[stepId] = `${base}/storage/v1/object/public/media/${posterPath}`
      } catch {
        // A missed poster shouldn't sink the whole ingest — the editor can
        // regenerate posters; the clip row just ships with an empty image_url.
      }
      progress('steps', (i + 1) / (clipPlan.length + 1))
    }

    return {
      ok: true,
      assetId: state.assetId,
      url: `${base}/storage/v1/object/public/media/${videoPath}`,
      duration,
      width: probe.video.videoWidth || null,
      height: probe.video.videoHeight || null,
      posters,
    }
  } finally {
    URL.revokeObjectURL(src)
  }
}

// Resolve once the recorder has flushed its final chunk. Safe to call whether the
// recording is live, already ended (tab closed), or this is a retry after upload
// failure (recorder long gone, blob retained).
async function ensureStopped() {
  clearTimeout(state.maxTimer)
  if (!state.recorder) return
  if (state.recorder.state === 'recording') state.recorder.stop()
  if (state.stopped) await state.stopped
  if (state.stream) {
    state.stream.getTracks().forEach((t) => t.stop())
    state.stream = null
  }
  if (state.video) {
    state.video.srcObject = null
    state.video = null
  }
  state.recorder = null
}

function loadProbe(src) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.muted = true
    video.preload = 'auto'
    video.onerror = () => reject(new Error('Could not read the recording'))
    video.onloadedmetadata = async () => {
      try {
        let duration = video.duration
        if (!Number.isFinite(duration) || duration <= 0) {
          // Seek far past the end; Chrome then computes and reports the real
          // duration for a streamed (MediaRecorder) WebM.
          video.currentTime = 1e9
          await onceEvent(video, 'seeked')
          duration = video.duration
          video.currentTime = 0
        }
        if (!Number.isFinite(duration) || duration <= 0) reject(new Error('Recording has no duration'))
        else resolve({ video, duration })
      } catch (e) {
        reject(e)
      }
    }
    video.src = src
  })
}

async function grabPosterAt(video, atSec, duration) {
  // Nudge off exact boundaries: t=0 is often a black or half-painted first frame,
  // and seeking to the exact end can land past the last frame.
  const t = Math.min(Math.max(atSec + 0.1, 0.1), Math.max(duration - 0.05, 0))
  if (Math.abs(video.currentTime - t) > 0.01) {
    video.currentTime = t
    await onceEvent(video, 'seeked')
  }
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  canvas.getContext('2d').drawImage(video, 0, 0)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  if (!blob) throw new Error('Poster frame failed')
  return blob
}

function b64ToBytes(b64) {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function onceEvent(el, name) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${name}`)), 15000)
    el.addEventListener(
      name,
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true },
    )
  })
}

// Storage reports a bad or expired JWT as 400 with a jwt-flavoured body, not
// 401 — surface the actual fix (reconnect, then retry) instead of an opaque
// "Storage error: 400".
function storageError(up) {
  const authish =
    up.status === 401 || ((up.status === 400 || up.status === 403) && /jwt|token/i.test(up.body || ''))
  return authish ? 'Session expired — reconnect to DemoStacker, then try again' : `Storage error: ${up.status}`
}

// XHR instead of fetch: fetch has no upload-progress events, and a multi-minute
// video upload with a frozen progress bar reads as a hang.
function uploadWithProgress(url, blob, headers, onPct, timeoutMs) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v)
    xhr.timeout = timeoutMs
    if (onPct) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total) onPct(e.loaded / e.total)
      }
    }
    xhr.onload = () =>
      resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, body: xhr.responseText || '' })
    xhr.onerror = () => reject(new Error('Network error during upload'))
    xhr.ontimeout = () => reject(new Error('Upload timed out'))
    xhr.send(blob)
  })
}

function progress(phase, pct) {
  chrome.runtime
    .sendMessage({ target: 'background', type: 'VIDEO_INGEST_PROGRESS', phase, pct })
    .catch(() => {})
}
