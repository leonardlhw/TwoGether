/**
 * Soft little sounds (made on the phone, no files): a pop when sending, a chime when a message
 * arrives, a sparkle for love, a happy run for celebrations. On by default; Settings can turn them off.
 */
const KEY = 'twogether.sounds'

export function soundsOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function setSoundsOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // only for now
  }
}

let ctx: AudioContext | null = null

type Note = [freq: number, at: number, length: number, volume?: number, type?: OscillatorType]

const SOUNDS: Record<string, Note[]> = {
  send: [[660, 0, 0.09, 0.12, 'sine'], [990, 0.05, 0.1, 0.08, 'sine']],
  receive: [[880, 0, 0.14, 0.12, 'sine'], [1318, 0.11, 0.2, 0.1, 'sine']],
  love: [[1046, 0, 0.12, 0.1, 'triangle'], [1318, 0.08, 0.12, 0.09, 'triangle'], [1568, 0.16, 0.22, 0.08, 'triangle']],
  celebrate: [[523, 0, 0.1, 0.1, 'triangle'], [659, 0.08, 0.1, 0.1, 'triangle'], [784, 0.16, 0.1, 0.1, 'triangle'], [1046, 0.24, 0.3, 0.1, 'triangle']],
  tap: [[520, 0, 0.05, 0.06, 'sine']],
}

export type SoundName = keyof typeof SOUNDS

export function playSound(name: SoundName) {
  if (!soundsOn()) return
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    ctx ??= new Ctx()
    const c = ctx
    c.resume?.()
    const now = c.currentTime
    for (const [freq, at, length, volume = 0.1, type = 'sine'] of SOUNDS[name]) {
      const osc = c.createOscillator()
      const gain = c.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, now + at)
      gain.gain.setValueAtTime(0.0001, now + at)
      gain.gain.exponentialRampToValueAtTime(volume, now + at + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + at + length)
      osc.connect(gain).connect(c.destination)
      osc.start(now + at)
      osc.stop(now + at + length + 0.05)
    }
  } catch {
    // no sound, no problem
  }
}
