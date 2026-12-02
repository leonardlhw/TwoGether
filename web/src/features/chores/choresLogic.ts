import { todayISO } from '../../lib/dates'
import type { ISODate, Item } from '../../lib/types'

/** A chore we share. Doing it earns its points for whoever did it. */
export interface ChoreData {
  title: string
  emoji: string
  points: number
  /**
   * How often: 'daily', 'weekly', 'anytime', 'days' (on certain weekdays, see `days`) or
   * 'interval' (every `interval` days).
   */
  every: 'daily' | 'weekly' | 'anytime' | 'days' | 'interval'
  /** For 'days': 0 = Sunday … 6 = Saturday. */
  days?: number[]
  /** For 'interval': every this many days. */
  interval?: number
  /** For 'daily': how many times a day (dishes ×3). 1 if missing. */
  timesPerDay?: number
  /** Whose job it is: a member id, 'both' (whoever, the default) or 'turns' (take turns). */
  who?: string
  /** A short tip shown under it ("blue bin on Tuesdays"). */
  note?: string
}

/** A chore was done. `by` is who did it (a member id or 'both'); the item's owner is who ticked it. */
export interface ChoreDoneData {
  choreId: string
  title: string
  points: number
  by?: string
  /** Points given by hand (not for a chore on the list). */
  bonus?: boolean
  /** Extra point included for doing it on the other person's turn (or their job). */
  extra?: number
}

/** What the loser of the week does for the winner (one shared item). */
export interface ChoreSettingsData {
  stake: string
}

export const PRESETS: ChoreData[] = [
  { title: 'Wash the dishes', emoji: '🍽️', points: 2, every: 'daily' },
  { title: 'Take out the trash', emoji: '🗑️', points: 1, every: 'daily' },
  { title: 'Cook dinner', emoji: '🍳', points: 3, every: 'daily' },
  { title: 'Do the laundry', emoji: '🧺', points: 3, every: 'weekly' },
  { title: 'Vacuum the floor', emoji: '🧹', points: 3, every: 'weekly' },
  { title: 'Clean the bathroom', emoji: '🚿', points: 4, every: 'weekly' },
  { title: 'Grocery run', emoji: '🛒', points: 2, every: 'anytime' },
  { title: 'Water the plants', emoji: '🪴', points: 1, every: 'interval', interval: 3 },
]

/** The Monday of the week `day` is in (weeks run Monday to Sunday). */
export function weekStart(day: ISODate): ISODate {
  const d = new Date(`${day}T12:00:00`)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return todayISO(d)
}

function addDays(day: ISODate, n: number): ISODate {
  const d = new Date(`${day}T12:00:00`)
  d.setDate(d.getDate() + n)
  return todayISO(d)
}

function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / 86_400_000)
}

const dayOf = (iso: string) => todayISO(new Date(iso))

/** Who did it: the `by` on the record, else whoever ticked it. */
export const doneBy = (d: Item<ChoreDoneData>) => d.data.by ?? d.owner

/** Points each person earned from one done chore ("both": everyone gets them). */
export function pointsFor(d: Item<ChoreDoneData>, member: string): number {
  const by = doneBy(d)
  return by === member || by === 'both' ? d.data.points : 0
}

/** Points per person for the week starting `monday`. */
export function weekPoints(dones: Item<ChoreDoneData>[], members: string[], monday: ISODate): Record<string, number> {
  const end = addDays(monday, 6)
  const out: Record<string, number> = Object.fromEntries(members.map((m) => [m, 0]))
  for (const d of dones) {
    const day = dayOf(d.createdAt)
    if (day < monday || day > end) continue
    for (const m of members) out[m] += pointsFor(d, m)
  }
  return out
}

/** Who won last week (null for a tie or nobody did anything). */
export function lastWeekWinner(dones: Item<ChoreDoneData>[], members: string[], today: ISODate): { winner: string | null; points: Record<string, number> } {
  const points = weekPoints(dones, members, addDays(weekStart(today), -7))
  const [a, b] = members.map((m) => points[m] ?? 0)
  const winner = members.length < 2 || a === b ? null : a > b ? members[0] : members[1]
  return { winner, points }
}

/**
 * When it was last done, whether it's due now, whether it was done today, and (for
 * "take turns") whose turn it is: whoever didn't do it last time.
 */
export function choreStatus(chore: Item<ChoreData>, dones: Item<ChoreDoneData>[], today: ISODate, members: string[] = []) {
  const mine = dones.filter((d) => d.data.choreId === chore.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const last = mine[0] ?? null
  const lastDay = last ? dayOf(last.createdAt) : null
  const doneToday = lastDay === today
  // Daily chores can be needed a few times a day: due until done that many times.
  const timesToday = mine.filter((d) => dayOf(d.createdAt) === today).length
  const timesNeeded = chore.data.every === 'daily' ? Math.max(1, chore.data.timesPerDay ?? 1) : 1
  const c = chore.data
  const weekday = new Date(`${today}T12:00:00`).getDay()
  const due =
    c.every === 'daily'
      ? timesToday < timesNeeded
      : c.every === 'weekly'
        ? !lastDay || lastDay < weekStart(today)
        : c.every === 'days'
          ? (c.days ?? []).includes(weekday) && !doneToday
          : c.every === 'interval'
            ? !lastDay || daysBetween(lastDay, today) >= Math.max(1, c.interval ?? 1)
            : false
  let turn: string | null = null
  if (c.who === 'turns' && members.length === 2) {
    const lastBy = last ? doneBy(last) : null
    turn = lastBy && lastBy !== 'both' ? (members.find((m) => m !== lastBy) ?? null) : members[0]
  } else if (c.who && c.who !== 'both') turn = c.who
  // Next time it's due (for "later" chores): a friendly hint.
  let next: ISODate | null = null
  if (!due && c.every !== 'anytime') {
    if (c.every === 'daily') next = addDays(today, 1)
    else if (c.every === 'weekly') next = addDays(weekStart(today), 7)
    else if (c.every === 'interval' && lastDay) next = addDays(lastDay, Math.max(1, c.interval ?? 1))
    else if (c.every === 'days' && c.days?.length)
      for (let i = 1; i <= 7; i++) if (c.days.includes((weekday + i) % 7)) {
        next = addDays(today, i)
        break
      }
  }
  return { last, due, doneToday, turn, next, timesToday, timesNeeded }
}
