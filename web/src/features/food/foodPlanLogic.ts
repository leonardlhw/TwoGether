import { addDays, daysBetween } from '../../lib/dates'
import type { ISODate, Item } from '../../lib/types'
import type { Slot } from '../meals/mealLogic'

/** Something we'd like to eat next time: what, where, when (and for which meal). */
export interface FoodPlanData {
  what: string
  where: string
  when: When
  /** The day it's for ('' = someday). Set when it's added. */
  day: ISODate | ''
  slot: Slot | null
  note?: string
  done: boolean
  /** Added by an approved "Can I?" request. */
  fromAsk?: string
}

export type When = 'now' | 'later' | 'today' | 'tomorrow' | 'weekend' | 'date' | 'someday'

export const WHENS: { id: When; emoji: string; label: string }[] = [
  { id: 'now', emoji: '⚡', label: 'Now' },
  { id: 'later', emoji: '🕒', label: 'Later today' },
  { id: 'tomorrow', emoji: '🌅', label: 'Tomorrow' },
  { id: 'weekend', emoji: '🎉', label: 'This weekend' },
  { id: 'date', emoji: '📅', label: 'Pick a day' },
  { id: 'someday', emoji: '💭', label: 'Someday' },
]

/** The day a "when" means, from `today` ("date" keeps the picked one; "someday" has none). */
export function dayFor(when: When, picked: ISODate | '', today: ISODate): ISODate | '' {
  if (when === 'now' || when === 'later' || when === 'today') return today
  if (when === 'tomorrow') return addDays(today, 1)
  if (when === 'weekend') {
    const dow = new Date(`${today}T12:00:00`).getDay()
    return dow === 6 || dow === 0 ? today : addDays(today, 6 - dow)
  }
  if (when === 'date') return picked
  return ''
}

export type PlanGroup = 'missed' | 'today' | 'tomorrow' | 'soon' | 'someday'

/** Which list a plan goes in: today, tomorrow, coming days, someday, or a past day we missed. */
export function groupOf(plan: FoodPlanData, today: ISODate): PlanGroup {
  if (!plan.day) return 'someday'
  const d = daysBetween(today, plan.day)
  if (d < 0) return 'missed'
  if (d === 0) return 'today'
  if (d === 1) return 'tomorrow'
  return 'soon'
}

/** Plans still to do, soonest first (missed ones first, then by day, someday last). */
export function upcomingPlans(plans: Item<FoodPlanData>[], today: ISODate): Item<FoodPlanData>[] {
  const order: Record<PlanGroup, number> = { missed: 0, today: 1, tomorrow: 2, soon: 3, someday: 4 }
  return plans
    .filter((p) => !p.data.done)
    .sort((a, b) => order[groupOf(a.data, today)] - order[groupOf(b.data, today)] || (a.data.day || '').localeCompare(b.data.day || '') || a.createdAt.localeCompare(b.createdAt))
}
