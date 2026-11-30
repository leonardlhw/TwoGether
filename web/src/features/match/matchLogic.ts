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
  { title: 'Karaoke night', emoji: '🎤' },
  { title: 'Picnic in the park', emoji: '🧺' },
  { title: 'Cycling together', emoji: '🚲' },
  { title: 'Pottery or painting class', emoji: '🎨' },
  { title: 'Stargazing', emoji: '🌌' },
  { title: 'Bake something together', emoji: '🧁' },
  { title: 'Day trip to a nearby town', emoji: '🚗' },
  { title: 'Visit a night market', emoji: '🌃' },
  { title: 'Rooftop dinner', emoji: '🌆' },
  { title: 'Theme park', emoji: '🎢' },
  { title: 'Aquarium or zoo', emoji: '🐠' },
  { title: 'Bookshop and coffee', emoji: '📚' },
  { title: 'Learn a dance together', emoji: '💃' },
  { title: 'Do a puzzle together', emoji: '🧩' },
  { title: 'Rainy day film marathon', emoji: '🌧️' },
  { title: 'Plan our dream trip', emoji: '🗺️' },
  { title: 'Volunteer together', emoji: '🤝' },
  { title: 'Photo walk', emoji: '📷' },
  { title: 'Spa night at home', emoji: '🛁' },
  { title: 'Try a new cuisine', emoji: '🥘' },
]

/** Ideas that fit the time of year (months 1–12), added to the deck in those months. */
export const SEASONAL_IDEAS: { title: string; emoji: string; months: number[] }[] = [
  { title: 'See the Christmas lights', emoji: '🎄', months: [12] },
  { title: 'Count down to the new year together', emoji: '🎆', months: [12, 1] },
  { title: 'Chinese New Year open house', emoji: '🧧', months: [1, 2] },
  { title: 'Valentine’s dinner', emoji: '🌹', months: [2] },
  { title: 'Ramadan bazaar food hunt', emoji: '🌙', months: [2, 3, 4] },
  { title: 'Mid-Autumn lanterns and mooncakes', emoji: '🏮', months: [9, 10] },
  { title: 'Deepavali lights walk', emoji: '🪔', months: [10, 11] },
  { title: 'Halloween costume night', emoji: '🎃', months: [10] },
  { title: 'Durian season feast', emoji: '🌳', months: [6, 7, 8] },
  { title: 'Beach day before the monsoon', emoji: '🏝️', months: [5, 6, 7, 8, 9] },
]

/** The ready-made ideas for this month: all the usual ones plus the seasonal ones. */
export function ideasFor(month: number): { title: string; emoji: string }[] {
  return [...MATCH_IDEAS, ...SEASONAL_IDEAS.filter((i) => i.months.includes(month))]
}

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
