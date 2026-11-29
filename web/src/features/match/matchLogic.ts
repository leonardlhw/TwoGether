import type { Item } from '../../lib/types'

/** One swipe: I liked (or passed on) an idea. A match = both of us liked the same `key`. */
export interface SwipeData {
  key: string
  title: string
  emoji: string
  like: boolean
}

export interface Card {
  key: string
  title: string
  emoji: string
  /** Where it came from, shown on the card. */
  from: 'idea' | 'bucket' | 'place'
  /** For ideas: the English title (translated when shown). */
  translate?: boolean
}

/** Ready-made ideas for the deck (on top of our bucket list and food places). */
export const MATCH_IDEAS: { title: string; emoji: string }[] = [
  { title: 'Movie night at home', emoji: '🍿' },
  { title: 'Night market food hunt', emoji: '🏮' },
  { title: 'Go to the cinema', emoji: '🎬' },
  { title: 'Cook dinner together', emoji: '👩‍🍳' },
  { title: 'Morning jog together', emoji: '🏃' },
  { title: 'Visit a museum', emoji: '🏛️' },
  { title: 'Board games night', emoji: '🎲' },
  { title: 'Spa day', emoji: '💆' },
  { title: 'Bubble tea date', emoji: '🧋' },
  { title: 'Bowling', emoji: '🎳' },
  { title: 'Ice skating', emoji: '⛸️' },
  { title: 'Sunset walk', emoji: '🌇' },
  { title: 'Try a new café', emoji: '☕' },
  { title: 'Go to the beach', emoji: '🏖️' },
  { title: 'Concert or live music', emoji: '🎸' },
  { title: 'Arcade games', emoji: '🕹️' },
  { title: 'Escape room', emoji: '🔐' },
  { title: 'Make a photo book', emoji: '📔' },
  { title: 'Hiking', emoji: '🥾' },
  { title: 'Sleep in and breakfast in bed', emoji: '🥞' },
]

/** Things I haven't swiped on yet, freshest kinds mixed in. */
export function deck(cards: Card[], swipes: Item<SwipeData>[], me: string): Card[] {
  const done = new Set(swipes.filter((s) => s.owner === me).map((s) => s.data.key))
  return cards.filter((c) => !done.has(c.key))
}

/** Keys we both liked, newest match first. */
export function matches(swipes: Item<SwipeData>[], me: string, partner: string | undefined): Item<SwipeData>[] {
  if (!partner) return []
  const theirs = new Map(swipes.filter((s) => s.owner === partner && s.data.like).map((s) => [s.data.key, s]))
  return swipes
    .filter((s) => s.owner === me && s.data.like && theirs.has(s.data.key))
    .map((s) => {
      const other = theirs.get(s.data.key)!
      return other.createdAt > s.createdAt ? other : s // the swipe that made it a match
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** Did my partner already like this? (Only checked after I like it, to celebrate the match.) */
export function partnerLiked(swipes: Item<SwipeData>[], key: string, partner: string | undefined) {
  return !!partner && swipes.some((s) => s.owner === partner && s.data.key === key && s.data.like)
}
