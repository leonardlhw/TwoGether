import { addDays, daysBetween } from '../../lib/dates'
import type { ISODate, Item, Member } from '../../lib/types'

/** One period: the day it started and (once over) the day it ended. */
export interface PeriodData {
  start: ISODate
  end: ISODate | null
  /** Whose period, when the partner logged it for them (otherwise the person who logged it). */
  who?: string
}

/** Whose period (or day log) this is: the person it's for, not necessarily who tapped. */
export function whose<T extends { who?: string }>(item: Item<T>): string {
  return item.data.who || item.owner
}

export interface CycleInfo {
  /** Average days from one start to the next (28 until there are two periods to go by). */
  cycle: number
  /** Average days a period lasts (5 until one has ended). */
  length: number
  last: Item<PeriodData> | null
  /** The day the next one is likely to start. */
  next: ISODate | null
  daysUntilNext: number | null
  /** 1, 2, 3… while on a period; null otherwise. */
  dayOfPeriod: number | null
}

/** One person's cycle from their logged periods, as of `today`. */
export function cycleInfo(periods: Item<PeriodData>[], owner: string, today: ISODate): CycleInfo {
  const mine = periods.filter((p) => whose(p) === owner && p.data.start <= today).sort((a, b) => a.data.start.localeCompare(b.data.start))
  const gaps: number[] = []
  for (let i = 1; i < mine.length; i++) {
    const gap = daysBetween(mine[i - 1].data.start, mine[i].data.start)
    if (gap >= 15 && gap <= 60) gaps.push(gap)
  }
  const recent = gaps.slice(-6)
  const cycle = recent.length ? Math.round(recent.reduce((s, g) => s + g, 0) / recent.length) : 28
  const lengths = mine.filter((p) => p.data.end).map((p) => daysBetween(p.data.start, p.data.end!) + 1).filter((n) => n >= 1 && n <= 12).slice(-6)
  const length = lengths.length ? Math.round(lengths.reduce((s, n) => s + n, 0) / lengths.length) : 5
  const last = mine.at(-1) ?? null
  if (!last) return { cycle, length, last, next: null, daysUntilNext: null, dayOfPeriod: null }
  const day = daysBetween(last.data.start, today) + 1
  // Still on it: not ended yet (and within 10 days), or today is on/before the day it ended.
  const on = last.data.end ? today <= last.data.end : day <= 10
  let next = addDays(last.data.start, cycle)
  while (next < today && !on) next = addDays(next, cycle) // a missed log: look ahead to the next likely one
  return { cycle, length, last, next, daysUntilNext: daysBetween(today, next), dayOfPeriod: on ? day : null }
}

/** Who tracks a period here: anyone not set as male, or anyone with a period logged. */
export function tracksPeriod(member: Member | undefined, periods: Item<PeriodData>[]): boolean {
  return !!member && (member.gender !== 'male' || periods.some((p) => whose(p) === member.id))
}
