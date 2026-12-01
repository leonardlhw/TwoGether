import { daysBetween, nextYearly } from '../../lib/dates'
import type { ISODate } from '../../lib/types'

export interface Milestone {
  key: string
  emoji: string
  /** i18n text and its values */
  title: string
  values: Record<string, string | number>
}

/** Day counts worth celebrating: every 100 days, plus 520 (我爱你) and 1314 (一生一世). */
export function isMilestoneDay(days: number): boolean {
  return days > 0 && (days % 100 === 0 || days === 520 || days === 1314 || days === 5200)
}

/** What we celebrate today (days together, anniversary, birthdays). */
export function milestonesToday(today: ISODate, startDate: ISODate | null, birthdays: { name: string; date: ISODate | null; me: boolean }[]): Milestone[] {
  const out: Milestone[] = []
  if (startDate) {
    const days = daysBetween(startDate, today)
    if (isMilestoneDay(days)) {
      out.push({ key: `days-${days}`, emoji: days === 520 ? '💌' : days === 1314 ? '💍' : '🎉', title: '{n} days together!', values: { n: days.toLocaleString() } })
    }
    const anniversary = nextYearly(startDate, today)
    if (anniversary.date === today && anniversary.years > 0) {
      out.push({ key: `anniversary-${anniversary.years}`, emoji: '💞', title: 'Happy {n} year anniversary!', values: { n: anniversary.years } })
    }
  }
  for (const b of birthdays) {
    if (b.date && nextYearly(b.date, today).date === today) {
      out.push({ key: `birthday-${b.name}-${today.slice(0, 4)}`, emoji: '🎂', title: b.me ? 'Happy birthday to you!' : 'It’s {name}’s birthday!', values: { name: b.name } })
    }
  }
  return out
}

/** The next day-count milestone and how far away it is. */
export function nextMilestone(today: ISODate, startDate: ISODate): { days: number; inDays: number } | null {
  const now = daysBetween(startDate, today)
  if (now < 0) return null
  for (let d = now + 1; d < now + 400; d++) if (isMilestoneDay(d)) return { days: d, inDays: d - now }
  return null
}

/**
 * A month-versary: today is the same day of the month we got together (on a short month, its last
 * day stands in for the 29th to 31st). Only on that exact date, and from one month on.
 * 13 months is { years: 1, months: 1 }.
 */
export function monthsTogetherOn(startDate: ISODate | null, today: ISODate): { total: number; years: number; months: number } | null {
  if (!startDate) return null
  const [sy, sm, sd] = startDate.split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)
  const total = (ty - sy) * 12 + (tm - sm)
  const lastDay = new Date(Date.UTC(ty, tm, 0)).getUTCDate()
  if (total < 1 || td !== Math.min(sd, lastDay)) return null
  return { total, years: Math.floor(total / 12), months: total % 12 }
}
