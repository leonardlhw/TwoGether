import { addDays, daysBetween } from '../../lib/dates'
import type { ISODate, Item } from '../../lib/types'
import { whose, type PeriodData } from './periodLogic'

/** How I feel on one day of my cycle: symptoms and (on a period) flow. One per day. */
export interface PeriodDayData {
  date: ISODate
  symptoms: string[]
  flow: 'light' | 'medium' | 'heavy' | null
  who?: string
}

/** "What I need today": asked of my partner, who answers "on my way" then "done". */
export interface CareAskData {
  need: string
  date: ISODate
  answer: 'coming' | 'done' | null
  /** I said thank you once it was done. */
  thanks?: boolean
}

/** Something my partner did for me on my period ("bringing you a warm drink"). */
export interface CareData {
  action: string
  to: string
  date: ISODate
  thanks?: boolean
}

export const SYMPTOMS: { id: string; emoji: string; label: string }[] = [
  { id: 'cramps', emoji: '😣', label: 'Cramps' },
  { id: 'headache', emoji: '🤕', label: 'Headache' },
  { id: 'bloated', emoji: '🎈', label: 'Bloated' },
  { id: 'tired', emoji: '😴', label: 'Tired' },
  { id: 'cravings', emoji: '🍫', label: 'Cravings' },
  { id: 'moody', emoji: '🌧️', label: 'Moody' },
  { id: 'fine', emoji: '😊', label: 'Feeling fine' },
]

export const FLOWS: { id: NonNullable<PeriodDayData['flow']>; label: string; dots: number }[] = [
  { id: 'light', label: 'A little', dots: 1 },
  { id: 'medium', label: 'Medium', dots: 2 },
  { id: 'heavy', label: 'A lot', dots: 3 },
]

export const NEEDS: { id: string; emoji: string; label: string }[] = [
  { id: 'hotwater', emoji: '🔥', label: 'Hot water bottle' },
  { id: 'chocolate', emoji: '🍫', label: 'Chocolate' },
  { id: 'drink', emoji: '🫖', label: 'Warm drink' },
  { id: 'cuddles', emoji: '🤗', label: 'Cuddles' },
  { id: 'massage', emoji: '💆', label: 'Massage' },
  { id: 'painkiller', emoji: '💊', label: 'Painkiller' },
  { id: 'space', emoji: '🙈', label: 'Some space' },
]

export const CARE_ACTIONS: { id: string; emoji: string; label: string; sent: string }[] = [
  { id: 'drink', emoji: '🫖', label: 'Bringing you a warm drink', sent: '{name} is bringing you a warm drink' },
  { id: 'chores', emoji: '🧹', label: 'I’ll do the chores today', sent: '{name} will do the chores today' },
  { id: 'dinner', emoji: '🍲', label: 'I’ll handle dinner', sent: '{name} will handle dinner' },
  { id: 'hug', emoji: '💌', label: 'Sending you a hug', sent: '{name} sent you a big hug' },
]

/** Things worth having at home before a period, for the "Stock up?" reminder. */
export const RESTOCK = ['Pads', 'Tampons', 'Chocolate', 'Ginger tea', 'Painkillers', 'Heat patches', 'Snacks']

export const needOf = (id: string) => NEEDS.find((n) => n.id === id)
export const careOf = (id: string) => CARE_ACTIONS.find((c) => c.id === id)

/** Gentle, general tips for the partner, by day of the period (day 4+ share one). */
export const TIPS = [
  'Day 1 is often the hardest. Offer a hot water bottle and keep plans light.',
  'Cramps can still be strong today. A warm drink and some cuddles go a long way.',
  'Energy is usually low. Take a chore off their plate without being asked.',
  'Usually easing off now. A small treat or a cosy night in is perfect.',
]
export function dayTip(day: number): string {
  return TIPS[Math.min(Math.max(day, 1), TIPS.length) - 1]
}

/**
 * On which day of a period a symptom was worst before: counts the symptom by day-of-period over
 * the owner's past periods (not the current one). Null until it has shown up at least twice.
 */
export function worstDay(periods: Item<PeriodData>[], days: Item<PeriodDayData>[], owner: string, symptom: string, today: ISODate): number | null {
  const starts = periods.filter((p) => whose(p) === owner && p.data.start < today).map((p) => p.data.start).sort()
  const counts = new Map<number, number>()
  let total = 0
  for (const d of days) {
    if (whose(d) !== owner || !d.data.symptoms.includes(symptom)) continue
    const start = [...starts].reverse().find((s) => s <= d.data.date)
    if (!start) continue
    const day = daysBetween(start, d.data.date) + 1
    if (day < 1 || day > 10) continue
    if (daysBetween(d.data.date, today) <= 0) continue // today doesn't predict today
    counts.set(day, (counts.get(day) ?? 0) + 1)
    total++
  }
  if (total < 2) return null
  let best: number | null = null
  for (const [day, n] of counts) if (best === null || n > counts.get(best)! || (n === counts.get(best)! && day < best)) best = day
  return best
}

export interface CycleRow {
  id: string
  start: ISODate
  /** Days it lasted (null while still going or never ended). */
  length: number | null
  /** Days until the next one started (null for the latest). */
  cycle: number | null
}

/** Past periods, newest first, with how long each lasted and how long the cycle was. */
export function cycleHistory(periods: Item<PeriodData>[], owner: string): CycleRow[] {
  const mine = periods.filter((p) => whose(p) === owner).sort((a, b) => a.data.start.localeCompare(b.data.start))
  return mine
    .map((p, i) => ({
      id: p.id,
      start: p.data.start,
      length: p.data.end ? daysBetween(p.data.start, p.data.end) + 1 : null,
      cycle: i + 1 < mine.length ? daysBetween(p.data.start, mine[i + 1].data.start) : null,
    }))
    .reverse()
}

/** Days late (more than a week past when it was due, and no new one logged); 0 when not late. */
export function daysLate(periods: Item<PeriodData>[], owner: string, cycle: number, today: ISODate): number {
  const last = periods.filter((p) => whose(p) === owner && p.data.start <= today).sort((a, b) => a.data.start.localeCompare(b.data.start)).at(-1)
  if (!last) return 0
  const due = addDays(last.data.start, cycle)
  const late = daysBetween(due, today)
  return late > 7 ? late : 0
}

/** Why a period's dates can't be saved (null if fine): end before start, in the future, or overlapping another. */
export function periodProblem(periods: Item<PeriodData>[], owner: string, start: ISODate, end: ISODate | null, today: ISODate, editingId?: string): string | null {
  if (!start) return 'Pick when it started.'
  if (start > today || (end && end > today)) return 'It can’t be in the future.'
  if (end && end < start) return 'The end can’t be before the start.'
  const clash = periods.some((p) => {
    if (p.id === editingId || whose(p) !== owner) return false
    const otherEnd = p.data.end ?? addDays(p.data.start, 9)
    return start <= otherEnd && (end ?? addDays(start, 9)) >= p.data.start
  })
  return clash ? 'It overlaps another period.' : null
}

/** Her own prediction settings (she knows her body best); the usual values until she changes them. */
export interface CycleSettingsData {
  /** How many days before a period PMS usually starts. */
  pmsDays: number
  /** Days from ovulation to the next period (the luteal phase; usually 14). */
  luteal: number
}
export const DEFAULT_CYCLE: CycleSettingsData = { pmsDays: 3, luteal: 14 }

/** `owner`'s settings (their newest saved one), or the usual values. */
export function cycleSettingsOf(items: Item<CycleSettingsData>[] | null | undefined, owner: string): CycleSettingsData {
  const mine = (items ?? []).filter((x) => x.owner === owner).at(-1)?.data
  return {
    pmsDays: Math.min(10, Math.max(1, mine?.pmsDays ?? DEFAULT_CYCLE.pmsDays)),
    luteal: Math.min(18, Math.max(9, mine?.luteal ?? DEFAULT_CYCLE.luteal)),
  }
}

/** Within the few days before it's due (PMS time), and not on it. */
export function pmsSoon(daysUntilNext: number | null, onPeriod: boolean, pmsDays = DEFAULT_CYCLE.pmsDays): boolean {
  return !onPeriod && daysUntilNext !== null && daysUntilNext >= 1 && daysUntilNext <= pmsDays
}

/** How often `me` took care of my partner: care sent, and their requests I finished. */
export function caringCount(care: Item<CareData>[], asks: Item<CareAskData>[], me: string): number {
  return care.filter((c) => c.owner === me).length + asks.filter((a) => a.owner !== me && a.data.answer === 'done').length
}

export type DayKind = 'period' | 'predicted' | 'pms' | null

export interface DayStatus {
  kind: DayKind
  /** Day N of the (logged or predicted) period. */
  day: number | null
  /** The logged period this day belongs to, if any. */
  period: Item<PeriodData> | null
}

/**
 * What a calendar day is for `owner`: a logged period day, a predicted one (from today on), or the
 * PMS days just before a predicted start. Predictions repeat for the following cycles too.
 */
export function dayStatus(periods: Item<PeriodData>[], owner: string, date: ISODate, today: ISODate, cycle: number, length: number, pmsDays = DEFAULT_CYCLE.pmsDays): DayStatus {
  const mine = periods.filter((p) => whose(p) === owner).sort((a, b) => a.data.start.localeCompare(b.data.start))
  for (const p of mine) {
    if (date < p.data.start) continue
    // Ongoing: up to today (at most 10 days); ended: up to its end.
    const end = p.data.end ?? (p.data.start <= today ? minDate(today, addDays(p.data.start, 9)) : p.data.start)
    if (date <= end) return { kind: 'period', day: daysBetween(p.data.start, date) + 1, period: p }
  }
  const last = mine.filter((p) => p.data.start <= today).at(-1)
  if (!last || date < today) return { kind: null, day: null, period: null }
  // The next starts after the last one, skipping any that were missed.
  let start = addDays(last.data.start, cycle)
  const ongoing = !last.data.end && daysBetween(last.data.start, today) < 10
  while (addDays(start, length - 1) < today && !ongoing) start = addDays(start, cycle)
  for (let i = 0; i < 12; i++, start = addDays(start, cycle)) {
    if (date < addDays(start, -pmsDays)) break
    if (date < start) return { kind: 'pms', day: null, period: null }
    if (date <= addDays(start, length - 1)) return { kind: 'predicted', day: daysBetween(start, date) + 1, period: null }
  }
  return { kind: null, day: null, period: null }
}

const minDate = (a: ISODate, b: ISODate) => (a < b ? a : b)

/** The days to show for a month (Monday first), padded with nulls before the 1st. */
export function monthDays(year: number, month: number): (ISODate | null)[] {
  const first = new Date(year, month, 1)
  const pad = (first.getDay() + 6) % 7
  const count = new Date(year, month + 1, 0).getDate()
  const out: (ISODate | null)[] = Array(pad).fill(null)
  for (let d = 1; d <= count; d++) out.push(`${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
  return out
}

/**
 * Roughly how likely one act of unprotected sex on a day leads to pregnancy, by days from ovulation
 * (the well-known fertile-window study by Wilcox et al., NEJM 1995, rounded). Outside it: very low.
 */
const PREGNANCY_BY_DAY: Record<number, number> = { [-5]: 10, [-4]: 16, [-3]: 14, [-2]: 27, [-1]: 31, 0: 33, 1: 5 }

export interface DayOdds {
  /** 0–100: how likely this day is a period day (100 when logged). */
  period: number
  /** 0–100, rough: chance of pregnancy from unprotected sex that day. */
  pregnancy: number
  level: 'low' | 'medium' | 'high'
  /** Days from the expected ovulation (0 = ovulation day), when it's near. */
  fromOvulation: number | null
  /** Whether it's a guess (no periods logged yet: everything is). */
  estimate: boolean
}

/** Standard normal cumulative probability (Abramowitz–Stegun approximation). */
function phi(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x))
  const d = 0.3989423 * Math.exp((-x * x) / 2)
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
  return x > 0 ? 1 - p : p
}

/** How much cycles vary (days), from the logged ones; at least 1.5. */
export function cycleSpread(periods: Item<PeriodData>[], owner: string): number {
  const starts = periods.filter((p) => whose(p) === owner).map((p) => p.data.start).sort()
  const gaps: number[] = []
  for (let i = 1; i < starts.length; i++) {
    const g = daysBetween(starts[i - 1], starts[i])
    if (g >= 15 && g <= 60) gaps.push(g)
  }
  if (gaps.length < 2) return 2.5
  const mean = gaps.reduce((s, g) => s + g, 0) / gaps.length
  const sd = Math.sqrt(gaps.reduce((s, g) => s + (g - mean) ** 2, 0) / (gaps.length - 1))
  return Math.max(1.5, sd)
}

/** Period chance and pregnancy chance for one day of `owner`'s cycle. */
export function dayOdds(periods: Item<PeriodData>[], owner: string, date: ISODate, today: ISODate, cycle: number, length: number, settings: CycleSettingsData = DEFAULT_CYCLE): DayOdds {
  const mine = periods.filter((p) => whose(p) === owner).sort((a, b) => a.data.start.localeCompare(b.data.start))
  const status = dayStatus(periods, owner, date, today, cycle, length, settings.pmsDays)
  const estimate = mine.length === 0
  // Period: logged days are certain; past days without one, none; ahead, a spread around the prediction.
  let period = 0
  if (status.kind === 'period') period = 100
  else if (date >= today && mine.length) {
    const last = mine.filter((p) => p.data.start <= today).at(-1) ?? mine[0]
    const spread = cycleSpread(periods, owner)
    let best = 0
    for (let k = 1; k <= 12; k++) {
      const start = addDays(last.data.start, cycle * k)
      if (start < addDays(today, -length)) continue
      const sd = spread * Math.sqrt(k)
      const offset = daysBetween(start, date) // where this day falls if it starts on time
      // It's a period day if the start lands between (date - length + 1) and date.
      const p = phi((offset + 0.5) / sd) - phi((offset - length + 0.5) / sd)
      best = Math.max(best, p)
      if (daysBetween(date, start) > 3 * sd + length) break
    }
    period = Math.round(best * 100)
  }
  // Pregnancy: around ovulation, `luteal` days (usually 14) before the next period starts.
  let next: ISODate | null = mine.find((p) => p.data.start > date)?.data.start ?? null
  if (!next && mine.length) {
    next = addDays(mine.at(-1)!.data.start, cycle)
    while (next <= date) next = addDays(next, cycle)
  }
  const fromOvulation = next ? daysBetween(addDays(next, -settings.luteal), date) : null
  const near = fromOvulation !== null && fromOvulation >= -5 && fromOvulation <= 1
  const pregnancy = status.kind === 'period' ? 1 : near ? PREGNANCY_BY_DAY[fromOvulation!] : next ? 2 : 0
  const level = pregnancy >= 20 ? 'high' : pregnancy >= 8 ? 'medium' : 'low'
  return { period, pregnancy, level, fromOvulation: near ? fromOvulation : null, estimate }
}
