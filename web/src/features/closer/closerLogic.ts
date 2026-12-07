import { todayISO } from '../../lib/dates'
import type { ISODate, Item } from '../../lib/types'

export type Window = 'morning' | 'afternoon' | 'night'

/** "I'm here": one per person per window, per day. */
export interface DailyCheckData {
  day: ISODate
  slot: Window
}

export const WINDOWS: { id: Window; emoji: string; label: string; hours: string }[] = [
  { id: 'morning', emoji: '☀️', label: 'Morning', hours: '5am – 12pm' },
  { id: 'afternoon', emoji: '🌤️', label: 'Afternoon', hours: '12pm – 6pm' },
  { id: 'night', emoji: '🌙', label: 'Night', hours: '6pm – 5am' },
]

/** Half the world: where we start each day. */
export const FAR_KM = 20_000

/**
 * Which window it is now, and the day it counts for. Night runs past midnight, so 1 am still
 * counts as last night.
 */
export function windowNow(now = new Date()): { slot: Window; day: ISODate } {
  const h = now.getHours()
  if (h >= 5 && h < 12) return { slot: 'morning', day: todayISO(now) }
  if (h >= 12 && h < 18) return { slot: 'afternoon', day: todayISO(now) }
  if (h >= 18) return { slot: 'night', day: todayISO(now) }
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  return { slot: 'night', day: todayISO(yesterday) }
}

export function checkedIn(items: Item<DailyCheckData>[], member: string, day: ISODate, slot: Window) {
  return items.some((c) => c.owner === member && c.data.day === day && c.data.slot === slot)
}

/** How many of the day's 6 check-ins (3 each) are done, 0 to 1. */
export function progress(items: Item<DailyCheckData>[], members: string[], day: ISODate): number {
  const total = WINDOWS.length * Math.max(1, members.length)
  let done = 0
  for (const m of members) for (const w of WINDOWS) if (checkedIn(items, m, day, w.id)) done++
  return Math.min(1, done / total)
}

/** One person's share of today's walk, 0 to 1: their own check-ins out of 3. Only they move for it. */
export function personProgress(items: Item<DailyCheckData>[], member: string, day: ISODate): number {
  return WINDOWS.filter((w) => checkedIn(items, member, day, w.id)).length / WINDOWS.length
}

export function distanceKm(p: number) {
  return Math.round((FAR_KM * (1 - p)) / 10) * 10
}

/** Days in a row (up to yesterday, or today if already complete) where we both did all 6. */
export function togetherStreak(items: Item<DailyCheckData>[], members: string[], today: ISODate): number {
  const full = (day: ISODate) => members.length > 0 && progress(items, members, day) >= 1
  const d = new Date(`${today}T12:00:00`)
  if (!full(today)) d.setDate(d.getDate() - 1)
  let n = 0
  while (full(todayISO(d))) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}
