import { todayISO } from '../../lib/dates'
import type { ISODate, Item } from '../../lib/types'

/** A chore we share. Doing it earns its points for whoever did it. */
export interface ChoreData {
  title: string
  emoji: string
  points: number
  /** How often it needs doing: 'daily', 'weekly' or 'anytime'. */
  every: 'daily' | 'weekly' | 'anytime'
}

/** Someone did a chore (the owner is who did it). */
export interface ChoreDoneData {
  choreId: string
  title: string
  points: number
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
  { title: 'Water the plants', emoji: '🪴', points: 1, every: 'anytime' },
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

const dayOf = (iso: string) => todayISO(new Date(iso))

/** Points per person for the week starting `monday`. */
export function weekPoints(dones: Item<ChoreDoneData>[], members: string[], monday: ISODate): Record<string, number> {
  const end = addDays(monday, 6)
  const out: Record<string, number> = Object.fromEntries(members.map((m) => [m, 0]))
  for (const d of dones) {
    const day = dayOf(d.createdAt)
    if (day >= monday && day <= end && d.owner in out) out[d.owner] += d.data.points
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

/** The latest time this chore was done, and whether it's due again. */
export function choreStatus(chore: Item<ChoreData>, dones: Item<ChoreDoneData>[], today: ISODate) {
  const mine = dones.filter((d) => d.data.choreId === chore.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const last = mine[0] ?? null
  const lastDay = last ? dayOf(last.createdAt) : null
  const due =
    chore.data.every === 'daily' ? lastDay !== today : chore.data.every === 'weekly' ? !lastDay || lastDay < weekStart(today) : false
  return { last, due }
}
