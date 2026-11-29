import { todayISO } from '../../lib/dates'
import type { ExpenseData } from '../../lib/money'
import { SETTLE_UP } from '../../lib/money'
import type { ISODate, Item, MoodData } from '../../lib/types'
import { goalOf, type BodyGoalData, type PoopData, type WaterData } from '../body/bodyLogic'
import type { ChatData } from '../chat/ChatScreen'
import type { HabitData, SlipData } from '../habits/habitLogic'

/** Which week the recap covers: on Sunday, this week so far; on Monday, last week. Other days: none. */
export function recapWeek(now: Date = new Date()): { start: ISODate; end: ISODate; thisWeek: boolean } | null {
  const day = now.getDay() // 0 = Sunday
  if (day !== 0 && day !== 1) return null
  const end = new Date(now)
  if (day === 1) end.setDate(end.getDate() - 1) // Monday looks back at the week that just ended
  const start = new Date(end)
  start.setDate(start.getDate() - 6)
  return { start: todayISO(start), end: todayISO(end), thisWeek: day === 0 }
}

export interface PersonRecap {
  messages: number
  waterDays: number
  poops: number
  coins: number
  /** Average mood level 1 to 5, or null if none shared. */
  mood: number | null
}

export interface Recap {
  people: Record<string, PersonRecap>
  messages: number
  /** Shared spending in cents (not personal items, not settling up). */
  spent: number
}

export interface RecapInput {
  members: string[]
  chat: Item<ChatData>[]
  water: Item<WaterData>[]
  goals: Item<BodyGoalData>[]
  poops: Item<PoopData>[]
  habits: Item<HabitData>[]
  slips: Item<SlipData>[]
  expenses: Item<ExpenseData>[]
  moods: Item<MoodData>[]
}

export function weekRecap(input: RecapInput, start: ISODate, end: ISODate): Recap {
  const inWeek = (iso: string) => {
    const d = todayISO(new Date(iso))
    return d >= start && d <= end
  }
  const days: ISODate[] = []
  for (let d = new Date(`${start}T12:00:00`); todayISO(d) <= end; d.setDate(d.getDate() + 1)) days.push(todayISO(d))

  const whoseHabit = new Map(input.habits.map((h) => [h.id, h.data.who]))
  const people: Record<string, PersonRecap> = {}
  for (const m of input.members) {
    const goal = goalOf(input.goals, m).waterMl
    const waterByDay = new Map<string, number>()
    for (const w of input.water) {
      if (w.owner === m && inWeek(w.createdAt)) {
        const d = todayISO(new Date(w.createdAt))
        waterByDay.set(d, (waterByDay.get(d) ?? 0) + w.data.ml)
      }
    }
    const moods = input.moods.filter((x) => x.owner === m && inWeek(x.createdAt)).map((x) => x.data.level)
    people[m] = {
      messages: input.chat.filter((c) => c.owner === m && !c.data.bot && inWeek(c.createdAt)).length,
      waterDays: days.filter((d) => (waterByDay.get(d) ?? 0) >= goal).length,
      poops: input.poops.filter((p) => p.owner === m && p.data.endAt && inWeek(p.data.startAt)).length,
      coins: input.slips.filter((s) => whoseHabit.get(s.data.habitId) === m && inWeek(s.createdAt)).length,
      mood: moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null,
    }
  }
  return {
    people,
    messages: Object.values(people).reduce((a, p) => a + p.messages, 0),
    spent: input.expenses
      .filter((e) => e.data.split !== 'personal' && e.data.category !== SETTLE_UP && e.data.date >= start && e.data.date <= end)
      .reduce((a, e) => a + e.data.amount, 0),
  }
}
