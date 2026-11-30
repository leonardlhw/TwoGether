import { useEffect, useRef, useState } from 'react'

const MAX_SECONDS = 120

/** The first audio format this phone can record that the server accepts (iPhone: mp4, Android: webm). */
function pickType(): { recorder: string; file: string } | null {
  if (typeof MediaRecorder === 'undefined') return null
  const options = [
    { recorder: 'audio/mp4', file: 'audio/mp4' },
    { recorder: 'audio/webm;codecs=opus', file: 'audio/webm' },
    { recorder: 'audio/webm', file: 'audio/webm' },
    { recorder: 'audio/ogg;codecs=opus', file: 'audio/ogg' },
  ]
  return options.find((o) => MediaRecorder.isTypeSupported(o.recorder)) ?? null
}

/**
 * The microphone, kept for a little while after a voice note. On iPhone a home-screen app
 * can't keep microphone permission between launches, and asks each time it opens the
 * mic: keeping it open briefly means several voice notes in a row only ask once.
 * Let go after 2 minutes unused, or as soon as the app goes to the background.
 */
const KEEP_MS = 2 * 60_000
let warm: MediaStream | null = null
let release: ReturnType<typeof setTimeout> | undefined

function letGo() {
  clearTimeout(release)
  warm?.getTracks().forEach((t) => t.stop())
  warm = null
}

async function microphone(): Promise<MediaStream> {
  clearTimeout(release)
  if (warm && warm.getAudioTracks().some((t) => t.readyState === 'live')) return warm
  warm = await navigator.mediaDevices.getUserMedia({ audio: true })
  return warm
}

function keepWarm() {
  clearTimeout(release)
  release = setTimeout(letGo, KEEP_MS)
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && letGo())
}

export function canRecord(): boolean {
  return !!navigator.mediaDevices?.getUserMedia && pickType() !== null
}

/**
 * Records a voice clip from the microphone. start() asks for the microphone the first time;
 * stop() resolves with the recording (or null if cancelled). Stops by itself after 2 minutes.
 */
export function useRecorder() {
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const startedAt = useRef(0)
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  const finish = useRef<((clip: { blob: Blob; seconds: number } | null) => void) | null>(null)
  const cancelled = useRef(false)

  useEffect(() => () => stopTracks(), [])

  /** Done with this clip: the microphone stays ready a little longer (see keepWarm). */
  function stopTracks() {
    clearInterval(timer.current)
    if (recorder.current) keepWarm()
  }

  async function start(): Promise<boolean> {
    setError(null)
    const type = pickType()
    if (!type) {
      setError('unsupported')
      return false
    }
    try {
      const stream = await microphone()
      const rec = new MediaRecorder(stream, { mimeType: type.recorder })
      chunks.current = []
      cancelled.current = false
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data)
      rec.onstop = () => {
        stopTracks()
        setRecording(false)
        const length = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000))
        const blob = new Blob(chunks.current, { type: type.file })
        finish.current?.(cancelled.current || blob.size === 0 ? null : { blob, seconds: length })
        finish.current = null
      }
      recorder.current = rec
      startedAt.current = Date.now()
      setSeconds(0)
      rec.start()
      setRecording(true)
      timer.current = setInterval(() => {
        const s = Math.round((Date.now() - startedAt.current) / 1000)
        setSeconds(s)
        if (s >= MAX_SECONDS) rec.stop()
      }, 250)
      return true
    } catch {
      setError('denied')
      return false
    }
  }

  function stop(cancel = false): Promise<{ blob: Blob; seconds: number } | null> {
    return new Promise((resolve) => {
      const rec = recorder.current
      if (!rec || rec.state === 'inactive') {
        resolve(null)
        return
      }
      cancelled.current = cancel
      finish.current = resolve
      rec.stop()
    })
  }

  return { recording, seconds, error, start, stop }
}

export function formatSeconds(s: number): string {
  return `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`
}
