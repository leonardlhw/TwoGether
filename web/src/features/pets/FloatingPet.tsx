import { useEffect, useRef, useState } from 'react'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import type { Item, Space } from '../../lib/types'
import { SPECIES, type PetData } from './pets'

/** My floating pet settings: one private "floating_pet" item each, so it follows me to all my devices. */
export interface FloatingPetData {
  show: boolean
  /** Which of our pets to show (its photo and sound). */
  petId: string | null
  /** My own uploaded picture instead of a pet photo. */
  imageId: string | null
  /** My own recorded sound instead of the made-up one. */
  voiceId: string | null
}

export const DEFAULT_FLOATING: FloatingPetData = { show: true, petId: null, imageId: null, voiceId: null }

export function floatingSettings(items: Item<FloatingPetData>[] | null, me: string): { item: Item<FloatingPetData> | null; data: FloatingPetData } {
  const item = items?.find((i) => i.owner === me) ?? null
  return { item, data: { ...DEFAULT_FLOATING, ...item?.data } }
}

const SIZE = 68
const POS_KEY = 'twogether.petPos'

const LINES = [
  'Pat pat! 🥰',
  'I love you both 💕',
  'Feed me? 🍖',
  'Drink some water! 💧',
  'Did you two hug today? 🤗',
  'Zzz… 😴',
  'No procrastinating! 🫙',
  "I'm watching you 👀",
  'Play with me! 🎾',
  'You are doing great ✨',
  'Kiss your partner 😘',
  'Snack time? 🍪',
]
export const PET_LINES = LINES

function savedPos(): { x: number; y: number } {
  try {
    const p = JSON.parse(localStorage.getItem(POS_KEY) ?? 'null')
    if (p && typeof p.x === 'number') return { x: p.x * innerWidth, y: p.y * innerHeight }
  } catch {
    // fall back to the default spot
  }
  return { x: innerWidth - SIZE - 14, y: innerHeight - SIZE - 150 }
}

function clamp(p: { x: number; y: number }) {
  return { x: Math.min(Math.max(4, p.x), innerWidth - SIZE - 4), y: Math.min(Math.max(50, p.y), innerHeight - SIZE - 70) }
}

let audio: AudioContext | null = null

/** A tiny made-up animal sound, so every pet "talks" even without a recording. */
export function playSpeciesSound(species: string) {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return
  audio ??= new Ctx()
  const ctx = audio
  ctx.resume?.()
  const now = ctx.currentTime

  const tone = (type: OscillatorType, start: number, length: number, freqs: [number, number][], volume = 0.25, filter?: number) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    freqs.forEach(([f, at], i) => (i ? osc.frequency.exponentialRampToValueAtTime(f, now + start + at) : osc.frequency.setValueAtTime(f, now + start)))
    gain.gain.setValueAtTime(0.0001, now + start)
    gain.gain.exponentialRampToValueAtTime(volume, now + start + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + start + length)
    let out: AudioNode = osc
    if (filter) {
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = filter
      bp.Q.value = 1.2
      osc.connect(bp)
      out = bp
    }
    out.connect(gain).connect(ctx.destination)
    osc.start(now + start)
    osc.stop(now + start + length + 0.05)
  }

  switch (species) {
    case 'Cat': // meeow
      tone('sawtooth', 0, 0.6, [[520, 0], [880, 0.18], [600, 0.55]], 0.3, 1400)
      break
    case 'Dog': // woof woof
      tone('sawtooth', 0, 0.16, [[260, 0], [140, 0.15]], 0.45, 600)
      tone('sawtooth', 0.22, 0.18, [[280, 0], [130, 0.17]], 0.45, 600)
      break
    case 'Bird': // tweet tweet
      tone('sine', 0, 0.12, [[2200, 0], [3400, 0.1]], 0.2)
      tone('sine', 0.16, 0.12, [[2400, 0], [3600, 0.1]], 0.2)
      tone('sine', 0.32, 0.16, [[2600, 0], [4000, 0.14]], 0.2)
      break
    case 'Fish': // blub
      tone('sine', 0, 0.15, [[300, 0], [900, 0.14]], 0.3)
      tone('sine', 0.2, 0.15, [[350, 0], [1000, 0.14]], 0.3)
      break
    default: // squeak
      tone('triangle', 0, 0.14, [[900, 0], [1700, 0.12]], 0.25)
      tone('triangle', 0.18, 0.18, [[1000, 0], [1900, 0.16]], 0.25)
  }
}

/** Our pet floats over every screen. Drag it anywhere; tap it and it says something. */
export function FloatingPet({ space }: { space: Space }) {
  const settings = useItems<FloatingPetData>('floating_pet')
  const pets = useItems<PetData>('pet')
  const { data } = floatingSettings(settings.data, space.me)
  const pet = pets.data?.find((p) => p.id === data.petId) ?? pets.data?.[0] ?? null
  const customImage = usePhotoUrl(data.imageId)
  const petPhoto = usePhotoUrl(data.imageId ? null : pet?.data.photoId)
  const voice = usePhotoUrl(data.voiceId)

  const [pos, setPos] = useState(savedPos)
  const [bubble, setBubble] = useState<string | null>(null)
  const [bounce, setBounce] = useState(0)
  const drag = useRef<{ dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null)
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    const onResize = () => setPos((p) => clamp(p))
    addEventListener('resize', onResize)
    return () => removeEventListener('resize', onResize)
  }, [])
  useEffect(() => () => clearTimeout(bubbleTimer.current), [])

  // Nothing to show until there is a pet or my own picture (and I haven't hidden it).
  if (!settings.data || !pets.data || !data.show || (!pet && !data.imageId)) return null

  const species = pet?.data.species ?? 'Other'
  const emoji = SPECIES.find((s) => s.value === species)?.emoji ?? '🐾'

  function speak() {
    setBounce((b) => b + 1)
    const line = t(LINES[Math.floor(Math.random() * LINES.length)])
    setBubble(pet ? `${pet.data.name}: ${line}` : line)
    clearTimeout(bubbleTimer.current)
    bubbleTimer.current = setTimeout(() => setBubble(null), 2600)
    navigator.vibrate?.(30)
    if (voice) {
      new Audio(voice).play().catch(() => playSpeciesSound(species))
    } else {
      playSpeciesSound(species)
    }
  }

  function down(e: React.PointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y, sx: e.clientX, sy: e.clientY, moved: false }
  }
  function move(e: React.PointerEvent<HTMLButtonElement>) {
    const d = drag.current
    if (!d) return
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return
    d.moved = true
    setPos(clamp({ x: e.clientX - d.dx, y: e.clientY - d.dy }))
  }
  function up() {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (!d.moved) return speak()
    try {
      localStorage.setItem(POS_KEY, JSON.stringify({ x: pos.x / innerWidth, y: pos.y / innerHeight }))
    } catch {
      // position just won't be remembered
    }
  }

  const leftSide = pos.x < innerWidth / 2
  return (
    <div className="floating-pet" style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}>
      {bubble && (
        <div className={leftSide ? 'pet-bubble left' : 'pet-bubble'} role="status">
          {bubble}
        </div>
      )}
      <button
        key={bounce}
        className={`${customImage ? 'pet-float custom' : 'pet-float'}${bounce ? ' bounce' : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => (drag.current = null)}
        aria-label={t('Tap {name}', { name: pet?.data.name ?? t('pet') })}
      >
        {customImage ? <img src={customImage} alt="" draggable={false} /> : petPhoto ? <img src={petPhoto} alt="" draggable={false} /> : <span>{emoji}</span>}
      </button>
    </div>
  )
}
