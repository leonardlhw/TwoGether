import type { Item } from '../../lib/types'
import type { Slot } from '../meals/mealLogic'

/** "Can I…?": one of us asks, the other says LET'S GO, NOOOOO, maybe, or suggests something else. */
export interface AskData {
  title: string
  emoji: string
  note?: string
  /** Who is asked (a member id). */
  to: string
  answer?: Answer | null
  reason?: string
  /** "How about…": what they suggest instead. */
  counter?: string
  answeredAt?: string | null
  /** Puppy eyes after a NO (at most 3). */
  begs?: number
  /** "Silence means yes": not answered by then → YES (set by the server). */
  silenceYesAt?: string | null
  auto?: boolean
  /** "Let me think a moment…": the person asked saw it and will answer later. */
  thinkingAt?: string | null
  /** Optional: what to add when it's a YES (added by the server, once). Older requests have one `then`. */
  then?: AskThen | null
  thens?: AskThen[] | null
  /** The records that YES added. */
  thenItemId?: string
  thenItemIds?: string[]
}

/** Something an approved request adds to another part of the app. */
export interface AskThen {
  kind: 'food_plan' | 'expense' | 'shopping' | 'event' | 'status' | 'trip' | 'bucket' | 'wish' | 'todo' | 'countdown'
  data: Record<string, unknown>
}

/** Every record a request will add on YES. */
export function thensOf(d: AskData): AskThen[] {
  return [...(d.then ? [d.then] : []), ...(d.thens ?? [])]
}

export type Answer = 'yes' | 'no' | 'maybe' | 'counter'

export const MAX_BEGS = 3

/** Quick ideas; the food ones come with a plan to eat (ticked for you, untick if not wanted). */
export const ASK_IDEAS: { emoji: string; title: string; food?: { what: string; slot: Slot | null } }[] = [
  { emoji: '🍛', title: 'Nasi lemak for dinner?', food: { what: 'Nasi lemak', slot: 'dinner' } },
  { emoji: '🧋', title: 'Bubble tea?', food: { what: 'Bubble tea', slot: 'snack' } },
  { emoji: '🍕', title: 'Order pizza tonight?', food: { what: 'Pizza', slot: 'dinner' } },
  { emoji: '🍰', title: 'Dessert?', food: { what: 'Dessert', slot: 'snack' } },
  { emoji: '🎮', title: 'One more game?' },
  { emoji: '🛍️', title: 'Can I buy this?' },
  { emoji: '😴', title: 'Sleep in tomorrow?' },
  { emoji: '🎬', title: 'Movie tonight?' },
  { emoji: '🍻', title: 'Drinks with friends?' },
  { emoji: '🏖️', title: 'Weekend getaway?' },
  { emoji: '🧽', title: 'Can you do the dishes for me?' },
  { emoji: '🎁', title: 'Can I get this as a gift?' },
]

export const ANSWERS: { value: Answer; emoji: string; label: string; speech: string }[] = [
  { value: 'yes', emoji: '🥳', label: 'LET’S GO!', speech: 'YES!! 🥳' },
  { value: 'no', emoji: '🙅', label: 'NOOOOOOO', speech: 'NOOOOOO! 🙅' },
  { value: 'maybe', emoji: '🤔', label: 'Hmm… maybe later', speech: 'Hmm… 🤔' },
  { value: 'counter', emoji: '💡', label: 'How about…', speech: 'How about… 💡' },
]

export const answerOf = (a: Answer | null | undefined) => ANSWERS.find((x) => x.value === a)

/** Requests waiting for my answer, oldest first. */
export function waitingForMe(asks: Item<AskData>[] | null | undefined, me: string): Item<AskData>[] {
  return (asks ?? []).filter((a) => a.data.to === me && !a.data.answer)
}

export interface Score {
  yes: number
  no: number
  other: number
  title: string | null
}

/** How each of us answered this month, with a silly title once there are a few answers. */
export function monthScore(asks: Item<AskData>[], member: string, month: string): Score {
  const mine = asks.filter((a) => a.data.to === member && a.data.answer && !a.data.auto && (a.data.answeredAt ?? a.updatedAt).startsWith(month))
  const yes = mine.filter((a) => a.data.answer === 'yes').length
  const no = mine.filter((a) => a.data.answer === 'no').length
  const other = mine.length - yes - no
  const total = mine.length
  const title = total < 3 ? null : yes / total >= 0.8 ? 'The Yes Queen 👑' : no / total >= 0.6 ? 'Strict boss 😤' : yes >= no ? 'Easy to convince 😌' : 'Tough negotiator 🧐'
  return { yes, no, other, title }
}
