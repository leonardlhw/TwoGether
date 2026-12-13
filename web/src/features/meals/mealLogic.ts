import type { Item, ISODate } from '../../lib/types'

export type Slot = 'breakfast' | 'lunch' | 'dinner' | 'supper' | 'snack'

/** One thing we ate: what, which meal, who ate it, and optionally where and a photo. */
export interface MealLogData {
  date: ISODate
  slot: Slot
  text: string
  /** 'both' or a member id. */
  who: string
  place: string
  /** The first photo (older records only have this one; chat cards and other screens read it). */
  photoId: string | null
  /** All its photos, in order (photoIds[0] === photoId). Older records have none: use mealPhotos(). */
  photoIds?: string[]
  /** 3 = loved it, 2 = fine, 1 = meh, 0 = not rated. */
  rating: 0 | 1 | 2 | 3
  /** false: don't also post it in our chat (only sent when adding). */
  chat?: boolean
  /** When we ate it, 'HH:MM' (older records have none). */
  time?: string
}

/** Most photos one meal can hold. */
export const MAX_MEAL_PHOTOS = 10

/** A meal's photos, old records (one photoId) included. */
export function mealPhotos(d: Pick<MealLogData, 'photoId' | 'photoIds'>): string[] {
  return d.photoIds?.length ? d.photoIds : d.photoId ? [d.photoId] : []
}

/** A usual time for each meal, for a day that isn't today. */
export const SLOT_TIME: Record<Slot, string> = { breakfast: '08:00', lunch: '12:30', snack: '15:30', dinner: '19:00', supper: '22:30' }

/** The meal for a clock time ('13:05' → lunch). */
export function slotForClock(hhmm: string): Slot {
  const [h, m] = hhmm.split(':').map(Number)
  const d = new Date()
  d.setHours(h || 0, m || 0, 0, 0)
  return slotForTime(d)
}

/** 'HH:MM' now, on this phone. */
export function nowClock(d = new Date()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export const SLOTS: { id: Slot; emoji: string; label: string }[] = [
  { id: 'breakfast', emoji: '🍳', label: 'Breakfast' },
  { id: 'lunch', emoji: '🍱', label: 'Lunch' },
  { id: 'dinner', emoji: '🍲', label: 'Dinner' },
  { id: 'supper', emoji: '🌙', label: 'Supper' },
  { id: 'snack', emoji: '🧋', label: 'Snacks & drinks' },
]

export const RATINGS = ['', '😕', '🙂', '😋'] as const
export const RATING_LABELS = ['', 'Meh', 'Fine', 'Loved it'] as const

/**
 * The meal you're most likely logging, from the time of day: breakfast 4:00–11:30, lunch
 * 11:30–17:00, dinner 17:00–22:00, supper 22:00–4:00. (Snacks are only ever picked by hand.)
 */
export function slotForTime(date = new Date()): Slot {
  const m = date.getHours() * 60 + date.getMinutes()
  if (m < 4 * 60) return 'supper'
  if (m < 11 * 60 + 30) return 'breakfast'
  if (m < 17 * 60) return 'lunch'
  if (m < 22 * 60) return 'dinner'
  return 'supper'
}

export function mealsOn(list: Item<MealLogData>[], day: ISODate): Item<MealLogData>[] {
  return list.filter((m) => m.data.date === day).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

/** Did this person eat it? ('both' counts for each of us.) */
export function ateIt(meal: MealLogData, member: string) {
  return meal.who === 'both' || meal.who === member
}

/** This week's totals for the summary line: meals logged, meals together, days with something logged. */
export function weekSummary(list: Item<MealLogData>[], days: ISODate[]) {
  const inWeek = list.filter((m) => days.includes(m.data.date) && m.data.slot !== 'snack')
  return {
    meals: inWeek.length,
    together: inWeek.filter((m) => m.data.who === 'both').length,
    days: new Set(inWeek.map((m) => m.data.date)).size,
  }
}

/** For each day of the week, how many meals each of us had (a "both" meal counts for each). Snacks left out. */
export function weekByDay(list: Item<MealLogData>[], days: ISODate[], people: string[]): { day: ISODate; counts: number[] }[] {
  return days.map((day) => {
    const on = list.filter((m) => m.data.date === day && m.data.slot !== 'snack')
    return { day, counts: people.map((p) => on.filter((m) => m.data.who === p || m.data.who === 'both').length) }
  })
}

/** Food we eat again and again: the most-logged dishes (by name, ignoring case), most first. */
export function favourites(list: Item<MealLogData>[], limit = 5): { text: string; count: number }[] {
  const counts = new Map<string, { text: string; count: number }>()
  for (const m of list) {
    const key = m.data.text.trim().toLowerCase()
    if (!key) continue
    const hit = counts.get(key)
    if (hit) hit.count++
    else counts.set(key, { text: m.data.text.trim(), count: 1 })
  }
  return [...counts.values()]
    .filter((x) => x.count > 1)
    .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text))
    .slice(0, limit)
}
