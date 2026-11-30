import { getLang } from './i18n'

/**
 * Writes out what I say while I record a voice message, using the phone's own speech recognition
 * (Safari and Chrome have it; nothing is sent to us). Off unless turned on, because on some phones the
 * recogniser and the recorder fight over the microphone.
 */
const KEY = 'twogether.voiceText'

type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

function ctor(): (new () => Recognition) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const canTranscribe = () => typeof window !== 'undefined' && !!ctor()

export function voiceTextOn(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function setVoiceTextOn(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    // stays off
  }
}

/** Starts listening; `stop()` gives what was heard ('' if nothing, or if it isn't available). */
export function startTranscribing(): { stop: () => Promise<string> } {
  const C = ctor()
  if (!C || !voiceTextOn()) return { stop: async () => '' }
  const finals: string[] = []
  let interim = ''
  let ended = false
  let onEnded: (() => void) | null = null
  let rec: Recognition
  try {
    rec = new C()
    rec.lang = getLang() === 'zh' ? 'zh-CN' : 'en-US'
    rec.continuous = true
    rec.interimResults = true
    rec.onresult = (e) => {
      interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]
        if (r.isFinal) finals.push(r[0].transcript.trim())
        else interim += r[0].transcript
      }
    }
    rec.onerror = () => {}
    rec.onend = () => {
      ended = true
      onEnded?.()
    }
    rec.start()
  } catch {
    return { stop: async () => '' }
  }
  return {
    stop: () =>
      new Promise((resolve) => {
        const done = () => resolve([...finals, interim.trim()].filter(Boolean).join(' ').slice(0, 2000))
        if (ended) return done()
        onEnded = done
        try {
          rec.stop()
        } catch {
          done()
        }
        setTimeout(done, 1500) // don't wait forever for the last words
      }),
  }
}
