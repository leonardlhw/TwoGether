import type { ISODate } from './types'

export interface EventData {
  title: string
  date: ISODate
  /** 'HH:MM' */
  start: string
  end: string
  /** A member id, or 'both'. */
  who: string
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
    .filter((e) => e.date === date)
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
