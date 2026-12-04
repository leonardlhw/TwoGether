import { todayISO } from '../../lib/dates'
import type { ISODate, Item } from '../../lib/types'
import { appLocale } from '../../lib/i18n'

/** One sleep: "Good night" sets start, "Good morning" sets end. */
export interface SleepData {
  start: string
  end: string | null
}

const HOUR = 3_600_000
/** Longer than this without "Good morning" counts as forgotten, not still asleep. */
const MAX_SLEEP = 16 * HOUR

export function asleepNow(sleeps: Item<SleepData>[], member: string, now = Date.now()): Item<SleepData> | null {
  return sleeps.find((s) => s.owner === member && !s.data.end && now - new Date(s.data.start).getTime() < MAX_SLEEP) ?? null
}

export function hoursOf(s: SleepData): number {
  if (!s.end) return 0
  const h = (new Date(s.end).getTime() - new Date(s.start).getTime()) / HOUR
  return h > 0 && h < 16 ? h : 0
}

export interface Night {
  /** The morning it ended (the day you woke up). */
  day: ISODate
  hours: number
  bedtime: string | null
}

/** The last `days` nights for one person, oldest first. Nights not tracked have 0 hours. */
export function lastNights(sleeps: Item<SleepData>[], member: string, today: ISODate, days = 7): Night[] {
  const mine = sleeps.filter((s) => s.owner === member && s.data.end)
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(`${today}T12:00:00`)
    d.setDate(d.getDate() - (days - 1 - i))
    const day = todayISO(d)
    const that = mine.filter((s) => todayISO(new Date(s.data.end!)) === day)
    return {
      day,
      hours: that.reduce((sum, s) => sum + hoursOf(s.data), 0),
      bedtime: that.map((s) => s.data.start).sort()[0] ?? null,
    }
  })
}

/** Bedtime as minutes after 6 pm, so 11:30 pm and 1:15 am compare the right way round. */
export function bedMinutes(iso: string): number {
  const d = new Date(iso)
  return (d.getHours() * 60 + d.getMinutes() - 18 * 60 + 24 * 60) % (24 * 60)
}

export function summary(nights: Night[]) {
  const tracked = nights.filter((n) => n.hours > 0)
  const avg = tracked.length ? tracked.reduce((s, n) => s + n.hours, 0) / tracked.length : 0
  const beds = tracked.filter((n) => n.bedtime).map((n) => bedMinutes(n.bedtime!))
  const avgBed = beds.length ? Math.round(beds.reduce((a, b) => a + b, 0) / beds.length) : null
  // after 1 am = more than 7 hours after 6 pm
  const late = beds.filter((m) => m > 7 * 60).length
  return { avg, avgBed, late, tracked: tracked.length }
}

export function formatHours(h: number): string {
  const total = Math.round(h * 60)
  return `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, '0')}m`
}

export function bedClock(minutesAfter6pm: number): string {
  const m = (minutesAfter6pm + 18 * 60) % (24 * 60)
  const d = new Date(2000, 0, 1, Math.floor(m / 60), m % 60)
  return d.toLocaleTimeString(appLocale(), { hour: 'numeric', minute: '2-digit' })
}
