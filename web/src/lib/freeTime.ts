import { daysBetween } from './dates'
import type { ISODate } from './types'

export interface EventData {
  title: string
  /** The first (or only) day. */
  date: ISODate
  /** 'HH:MM' */
  start: string
  end: string
  /** A member id, or 'both'. */
  who: string
  /** 'weekly' repeats on the same weekday from `date` on (until `until`, if set). Older events have none. */
  repeat?: 'none' | 'weekly'
  until?: ISODate | null
  /** While it's on, this is the status of whoever it's for ("💻 Working"); none if missing. */
  status?: { emoji: string; text: string; textZh: string } | null
}

/** Does this event happen on `day`? One-off events on their date; weekly ones on the same weekday. */
export function occursOn(e: EventData, day: ISODate): boolean {
  if (e.repeat !== 'weekly') return e.date === day
  const diff = daysBetween(e.date, day)
  return diff >= 0 && diff % 7 === 0 && (!e.until || day <= e.until)
}

/** The events of one day, earliest first. */
export function eventsOn<T extends { data: EventData }>(items: T[], day: ISODate): T[] {
  return items.filter((i) => occursOn(i.data, day)).sort((a, b) => a.data.start.localeCompare(b.data.start))
}

export const DAY_START = '08:00'
export const DAY_END = '23:00'

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export function toHHMM(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/**
 * Slots on `date` between 08:00 and 23:00 when neither of us has anything on,
 * at least `minLength` minutes long.
 */
export function freeTogether(events: EventData[], date: ISODate, minLength = 30): { start: string; end: string }[] {
  const busy = events
    .filter((e) => occursOn(e, date))
    .map((e) => [toMinutes(e.start), toMinutes(e.end)] as const)
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0])

  const free: { start: string; end: string }[] = []
  let cursor = toMinutes(DAY_START)
  const end = toMinutes(DAY_END)
  for (const [s, e] of busy) {
    if (s - cursor >= minLength) free.push({ start: toHHMM(cursor), end: toHHMM(Math.min(s, end)) })
    cursor = Math.max(cursor, e)
    if (cursor >= end) break
  }
  if (end - cursor >= minLength) free.push({ start: toHHMM(cursor), end: toHHMM(end) })
  return free
}
