import { onAnyScroll } from '../../lib/scroll'
import { useEffect, useRef, useState } from 'react'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import type { Item, Space } from '../../lib/types'
import { SPECIES, type PetData } from './pets'

/**
 * My floating pet settings: one private "floating_pet" item each, so they follow me to all my devices.
 * Every pet floats; each can be hidden, given my own picture, or my own recorded sound.
 */
export interface FloatingPetData {
  show: boolean
  /** Pet ids I chose not to show. */
  hidden?: string[]
  /** Pet id (or OWN) -> my uploaded picture for it. */
  images?: Record<string, string>
  /** Pet id (or OWN) -> my recorded sound for it. */
  voices?: Record<string, string>
  /** Older single-pet settings, carried over to the pet they were for. */
  petId?: string | null
  imageId?: string | null
  voiceId?: string | null
}

/** A floater that is just my own picture, for when we have no pets. */
export const OWN = '_own'

export interface Floater {
  id: string
  name: string
  species: string
  petPhotoId: string | null
  imageId: string | null
  voiceId: string | null
}

export function floatingSettings(items: Item<FloatingPetData>[] | null, me: string, pets: Item<PetData>[] | null = null) {
  // One shared setting for both of us (the newest wins); older per-person settings carry over until the first change.
  const shared = [...(items ?? [])].filter((i) => i.visibility === 'shared').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  const item = shared ?? items?.find((i) => i.owner === me) ?? null
  const raw = item?.data ?? { show: true }
  const legacyFor = raw.petId ?? pets?.[0]?.id ?? OWN
  const data: Required<Pick<FloatingPetData, 'show' | 'hidden' | 'images' | 'voices'>> = {
    show: raw.show ?? true,
    hidden: raw.hidden ?? [],
    images: raw.images ?? (raw.imageId ? { [legacyFor]: raw.imageId } : {}),
    voices: raw.voices ?? (raw.voiceId ? { [legacyFor]: raw.voiceId } : {}),
  }
  return { item, data }
}

export type FloatingSettings = ReturnType<typeof floatingSettings>['data']

/** Everything that floats: each pet I haven't hidden, plus my own picture if we have no pets. */
export function floaters(data: FloatingSettings, pets: Item<PetData>[]): Floater[] {
  const list: Floater[] = pets.map((p) => ({
    id: p.id,
    name: p.data.name,
    species: p.data.species,
    petPhotoId: p.data.photoId,
    imageId: data.images[p.id] ?? null,
    voiceId: data.voices[p.id] ?? null,
  }))
  if (!pets.length && data.images[OWN]) {
    list.push({ id: OWN, name: '', species: 'Other', petPhotoId: null, imageId: data.images[OWN], voiceId: data.voices[OWN] ?? null })
  }
  return list.filter((f) => !data.hidden.includes(f.id))
}

const SIZE = 58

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

const posKey = (id: string) => `twogether.petPos.${id}`

/** Where this pet was left on this phone; new pets line up down the right edge. */
function savedPos(id: string, index: number): { x: number; y: number } {
  try {
    const p = JSON.parse(localStorage.getItem(posKey(id)) ?? 'null')
    if (p && typeof p.x === 'number') return clamp({ x: p.x * innerWidth, y: p.y * innerHeight })
  } catch {
    // fall back to the default spot
  }
  return clamp({ x: innerWidth, y: innerHeight - SIZE - 96 - index * (SIZE + 12) })
}

export function resetPetPositions() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('twogether.petPos')).forEach((k) => localStorage.removeItem(k))
  } catch {
    // nothing saved
  }
}

/** Parked pets sit fully on screen, a little in from the edge (no longer half tucked away). */
const EDGE_GAP = 6

function clamp(p: { x: number; y: number }) {
  return { x: Math.min(Math.max(EDGE_GAP, p.x), innerWidth - SIZE - EDGE_GAP), y: Math.min(Math.max(50, p.y), innerHeight - SIZE - 70) }
}

/** Where every floating pet is right now (this phone), so none lands on top of another. */
const spots = new Map<string, { x: number; y: number }>()

function overlaps(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.abs(a.x - b.x) < SIZE + 4 && Math.abs(a.y - b.y) < SIZE + 4
}

/** `want`, or the nearest spot up or down the same side where it doesn't touch another pet. */
export function freeSpot(id: string, want: { x: number; y: number }, others: { x: number; y: number }[] = [...spots.entries()].filter(([k]) => k !== id).map(([, v]) => v)) {
  const step = SIZE + 10
  for (let i = 0; i < 40; i++) {
    const dy = i === 0 ? 0 : Math.ceil(i / 2) * step * (i % 2 ? 1 : -1)
    const p = clamp({ x: want.x, y: want.y + dy })
    if (!others.some((o) => overlaps(p, o))) return p
  }
  // The whole side is full: try the other side.
  const other = clamp({ x: want.x + SIZE / 2 < innerWidth / 2 ? innerWidth : 0, y: want.y })
  return others.some((o) => overlaps(other, o)) ? clamp(want) : other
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

/** Our pets float over every screen. Drag them anywhere; tap one and it says something. */
export function FloatingPets({ space }: { space: Space }) {
  const settings = useItems<FloatingPetData>('floating_pet')
  const pets = useItems<PetData>('pet')
  // When either of us logs a meal, the pets have a nibble too.
  const meals = useItems<{ text: string }>('meal_log', 1)
  const latestMeal = meals.data?.[0]?.id ?? null
  const [faded, setFaded] = useState(false)

  // Fade while scrolling so they never hide what you're reading for long.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const onScroll = () => {
      setFaded(true)
      clearTimeout(timer)
      timer = setTimeout(() => setFaded(false), 700)
    }
    const stop = onAnyScroll(onScroll)
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [])

  if (!settings.data || !pets.data) return null
  const { data } = floatingSettings(settings.data, space.me, pets.data)
  if (!data.show) return null
  return (
    <>
      {floaters(data, pets.data).map((f, i) => (
        <FloatingPet key={f.id} floater={f} index={i} faded={faded} meal={latestMeal} />
      ))}
    </>
  )
}

function FloatingPet({ floater, index, faded, meal }: { floater: Floater; index: number; faded: boolean; meal: string | null }) {
  const customImage = usePhotoUrl(floater.imageId)
  const petPhoto = usePhotoUrl(floater.imageId ? null : floater.petPhotoId)
  const voice = usePhotoUrl(floater.voiceId)
  // Starts where it was left, moved along if another pet is already there.
  const [pos, setPos] = useState(() => {
    const p = freeSpot(floater.id, savedPos(floater.id, index))
    spots.set(floater.id, p)
    return p
  })
  useEffect(() => {
    spots.set(floater.id, pos)
  }, [floater.id, pos])
  useEffect(() => () => void spots.delete(floater.id), [floater.id])
  const [bubble, setBubble] = useState<string | null>(null)
  const [bounce, setBounce] = useState(0)
  const [settling, setSettling] = useState(false)
  const drag = useRef<{ dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null)
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [act, setAct] = useState<'eat' | 'jump' | null>(null)
  const lastTap = useRef(0)
  const firstMeal = useRef<string | null | undefined>(undefined)
  const [hour, setHour] = useState(new Date().getHours())
  const asleep = hour >= 22 || hour < 7

  useEffect(() => {
    const id = setInterval(() => setHour(new Date().getHours()), 60_000)
    return () => clearInterval(id)
  }, [])

  // A new meal (not the one there when the app opened): nom nom.
  useEffect(() => {
    if (firstMeal.current === undefined) {
      firstMeal.current = meal
      return
    }
    if (!meal || meal === firstMeal.current) return
    firstMeal.current = meal
    setAct('eat')
    say(`${floater.name ? `${floater.name}: ` : ''}${t('Nom nom! Share with me? 🍖')}`)
    const id = setTimeout(() => setAct(null), 2400)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meal])

  function say(text: string) {
    setBubble(text)
    clearTimeout(bubbleTimer.current)
    bubbleTimer.current = setTimeout(() => setBubble(null), 2600)
  }

  useEffect(() => {
    const onResize = () => setPos((p) => freeSpot(floater.id, clamp(p)))
    addEventListener('resize', onResize)
    return () => removeEventListener('resize', onResize)
  }, [])
  useEffect(() => () => clearTimeout(bubbleTimer.current), [])

  const emoji = SPECIES.find((s) => s.value === floater.species)?.emoji ?? '🐾'

  function speak() {
    // Double tap: a happy hop.
    const now = Date.now()
    if (now - lastTap.current < 380) {
      lastTap.current = 0
      setAct('jump')
      setTimeout(() => setAct(null), 700)
      navigator.vibrate?.([20, 40, 20])
      return
    }
    lastTap.current = now
    if (asleep) {
      setBounce((b) => b + 1)
      say(`${floater.name ? `${floater.name}: ` : ''}${t('Zzz… five more minutes 😴')}`)
      return
    }
    setBounce((b) => b + 1)
    const line = t(LINES[Math.floor(Math.random() * LINES.length)])
    setBubble(floater.name ? `${floater.name}: ${line}` : line)
    clearTimeout(bubbleTimer.current)
    bubbleTimer.current = setTimeout(() => setBubble(null), 2600)
    navigator.vibrate?.(30)
    if (voice) {
      new Audio(voice).play().catch(() => playSpeciesSound(floater.species))
    } else {
      playSpeciesSound(floater.species)
    }
  }

  function down(e: React.PointerEvent<HTMLButtonElement>) {
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // keeps working without capture
    }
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
    // Snap to the nearest side, like chat bubbles on a phone, so it stays out of the middle.
    // …and never on top of another pet: slide to the nearest free spot on that side.
    const snapped = freeSpot(floater.id, clamp({ x: pos.x + SIZE / 2 < innerWidth / 2 ? 0 : innerWidth, y: pos.y }))
    setSettling(true)
    setPos(snapped)
    setTimeout(() => setSettling(false), 320)
    try {
      localStorage.setItem(posKey(floater.id), JSON.stringify({ x: snapped.x / innerWidth, y: snapped.y / innerHeight }))
    } catch {
      // position just won't be remembered
    }
  }

  const leftSide = pos.x < innerWidth / 2
  // A tucked pet pokes past the screen edge. Nothing may actually stick out (iPhone would let the
  // whole page slide sideways), so the box stays on screen and the part past the edge is clipped.
  const visLeft = Math.max(0, pos.x)
  const visWidth = Math.max(1, Math.min(innerWidth, pos.x + SIZE) - visLeft)
  return (
    <div
      className={`floating-pet${faded ? ' faded' : ''}${settling ? ' settling' : ''}${asleep && !act ? ' asleep' : ''}${act ? ` ${act}` : ''}`}
      // Its own layer in screen transitions, so it stays put while the page slides.
      style={{ transform: `translate(${visLeft}px, ${pos.y}px)`, width: visWidth, viewTransitionName: `pet-${index}` }}
    >
      {bubble && (
        <div className={leftSide ? 'pet-bubble left' : 'pet-bubble'} role="status">
          {bubble}
        </div>
      )}
      <div className="pet-clip">
        <button
          key={bounce}
          className={`${customImage ? 'pet-float custom' : 'pet-float'}${bounce ? ' bounce' : ''}`}
          style={{ marginLeft: pos.x - visLeft }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => (drag.current = null)}
          aria-label={t('Tap {name}', { name: floater.name || t('pet') })}
        >
          <span className="pet-body">
            {customImage ? <img src={customImage} alt="" draggable={false} /> : petPhoto ? <img src={petPhoto} alt="" draggable={false} /> : <span>{emoji}</span>}
          </span>
        </button>
        {asleep && !act && (
          <span className="pet-zzz" aria-hidden>
            💤
          </span>
        )}
        {act === 'eat' && (
          <span className="pet-snack" aria-hidden>
            🍖
          </span>
        )}
      </div>
    </div>
  )
}
