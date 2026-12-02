import { getLang, t } from './i18n'
import type { ISODate } from './types'

const DAY_MS = 86_400_000

/** Today's calendar date on this device, as 'YYYY-MM-DD'. */
export function todayISO(now: Date = new Date()): ISODate {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parts(iso: ISODate): [number, number, number] {
  const [y, m, d] = iso.split('-').map(Number)
  return [y, m, d]
}

/** Whole days since 1970-01-01 for a calendar date, ignoring time zones and daylight saving. */
function dayNumber(iso: ISODate): number {
  const [y, m, d] = parts(iso)
  return Date.UTC(y, m - 1, d) / DAY_MS
}

export function daysBetween(from: ISODate, to: ISODate): number {
  return dayNumber(to) - dayNumber(from)
}

function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
}

function iso(y: number, m: number, d: number): ISODate {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/**
 * The next time a yearly date (anniversary, birthday) falls on or after `today`.
 * A 29 February date is celebrated on 28 February in non-leap years.
 * `years` is how many years it will be on that day (e.g. 3 for a third anniversary).
 */
export function nextYearly(original: ISODate, today: ISODate): { date: ISODate; years: number } {
  const [oy, om, od] = parts(original)
  const [ty] = parts(today)
  for (let y = ty; ; y++) {
    const day = om === 2 && od === 29 && !isLeapYear(y) ? 28 : od
    const date = iso(y, om, day)
    if (daysBetween(today, date) >= 0) return { date, years: y - oy }
  }
}

/** Days left until `date`, as words: "Today", "Tomorrow", "In 12 days". */
export function daysLeftLabel(daysLeft: number): string {
  if (daysLeft === 0) return t('Today')
  if (daysLeft === 1) return t('Tomorrow')
  return t('In {n} days', { n: daysLeft })
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Today", "Yesterday" or "Tomorrow" for those days; null for any other. */
export function relativeDay(day: ISODate, today: ISODate = todayISO()): string | null {
  if (day === today) return t('Today')
  if (day === addDays(today, -1)) return t('Yesterday')
  if (day === addDays(today, 1)) return t('Tomorrow')
  return null
}

/**
 * "Today" / "Yesterday" / "Tomorrow" for those days (so nobody mistakes today's record for an old
 * one), else "20 Dec", or "20 Dec 2027" when it is not in the current year. `relative: false` for
 * plain dates (date ranges).
 */
export function formatDate(date: ISODate, today: ISODate = todayISO(), options: { relative?: boolean } = {}): string {
  if (options.relative !== false) {
    const near = relativeDay(date, today)
    if (near) return near
  }
  const [y, m, d] = parts(date)
  const sameYear = y === parts(today)[0]
  if (getLang() === 'zh') return `${sameYear ? '' : `${y}年`}${m}月${d}日`
  const label = `${d} ${MONTHS[m - 1]}`
  return sameYear ? label : `${label} ${y}`
}

/** "Today, 10:30 AM", "Yesterday, 9:05 PM" or "29 Nov, 10:46 PM" for a moment in time. */
export function formatDayTime(iso: string, today: ISODate = todayISO()): string {
  const at = new Date(iso)
  const time = at.toLocaleTimeString(getLang() === 'zh' ? 'zh-CN' : [], { hour: 'numeric', minute: '2-digit' })
  return `${formatDate(todayISO(at), today)}${getLang() === 'zh' ? ' ' : ', '}${time}`
}

/** "14 Feb 2023", always with the year. */
export function formatLongDate(date: ISODate): string {
  const [y, m, d] = parts(date)
  if (getLang() === 'zh') return `${y}年${m}月${d}日`
  return `${d} ${MONTHS[m - 1]} ${y}`
}

export function ordinal(n: number): string {
  if (getLang() === 'zh') return `${n}`
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return `${n}${s}`
}

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago". */
export function timeAgo(timestamp: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(timestamp).getTime()) / 60_000)
  if (minutes < 1) return t('just now')
  if (minutes < 60) return t('{n} min ago', { n: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('{n} h ago', { n: hours })
  const days = daysBetween(todayISO(new Date(timestamp)), todayISO(now))
  return days <= 1 ? t('yesterday') : t('{n} days ago', { n: days })
}

/** The day `n` days after (or before, if negative) `day`. */
export function addDays(day: ISODate, n: number): ISODate {
  const d = new Date(`${day}T12:00:00`)
  d.setDate(d.getDate() + n)
  return todayISO(d)
}

/**
 * A server time that sorts correctly as text: always "YYYY-MM-DDTHH:MM:SS.sssZ". Older copies may
 * say "…15.87Z" for "…15.870Z", which as text sorts after "…15.871Z".
 */
export function timeKey(iso: string): string {
  if (iso.length === 24 && iso.endsWith('Z')) return iso
  const ms = Date.parse(iso)
  return Number.isNaN(ms) ? iso : new Date(ms).toISOString()
}
