import type { Item } from '../../lib/types'

/**
 * A habit jar: every slip (procrastinating, staying up late, skipping the gym…) drops a coin in.
 * When the coins reach the limit, the agreed punishment is due; doing it empties the jar.
 * Going `rewardDays` without a slip earns the agreed reward.
 */
export interface HabitData {
  title: string
  emoji: string
  /** Whose habit it is (a member id). Either of us can drop a coin. */
  who: string
  limit: number
  punishment: string
  reward: string
  rewardDays: number
  /** When the jar was last emptied (punishment done). Coins count from here. */
  resetAt: string
  /** When the current clean streak started counting (start, or the last reward claimed). */
  rewardFrom: string
}

export interface SlipData {
  habitId: string
  habitTitle: string
  note: string
}

const DAY_MS = 86_400_000

export interface JarState {
  coins: number
  over: boolean
  cleanDays: number
  rewardReady: boolean
  /** 0 to 1, toward the next reward. */
  rewardProgress: number
  lastSlip: Item<SlipData> | null
}

export function jarState(habit: HabitData, habitId: string, slips: Item<SlipData>[], now: Date = new Date()): JarState {
  const mine = slips.filter((s) => s.data.habitId === habitId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const coins = mine.filter((s) => s.createdAt > habit.resetAt).length
  const lastSlip = mine[0] ?? null
  const streakFrom = [habit.rewardFrom, lastSlip?.createdAt ?? ''].sort().at(-1)!
  const cleanDays = Math.max(0, Math.floor((now.getTime() - new Date(streakFrom).getTime()) / DAY_MS))
  const over = coins >= habit.limit
  return {
    coins,
    over,
    cleanDays,
    rewardReady: !over && cleanDays >= habit.rewardDays,
    rewardProgress: Math.min(1, cleanDays / Math.max(1, habit.rewardDays)),
    lastSlip,
  }
}

export const HABIT_IDEAS: { emoji: string; title: string; punishment: string; reward: string }[] = [
  { emoji: '⏰', title: 'Procrastinating', punishment: 'Do the dishes for a week', reward: 'Movie night of your choice' },
  { emoji: '📱', title: 'Phone in bed', punishment: 'Give a 10-minute massage', reward: 'Breakfast in bed' },
  { emoji: '🌙', title: 'Sleeping after 1 am', punishment: 'Treat bubble tea', reward: 'A lazy Sunday together' },
  { emoji: '🍟', title: 'Junk food', punishment: 'Cook dinner', reward: 'Favourite dessert' },
  { emoji: '😤', title: 'Being grumpy', punishment: 'Write a love note', reward: 'A surprise date' },
  { emoji: '🏃', title: 'Skipping exercise', punishment: '50 squats', reward: 'New workout gear' },
]

/** Slips in each of the last `weeks` weeks (Monday to Sunday, oldest first), for one habit. */
export function slipsByWeek(habitId: string, slips: Item<SlipData>[], weeks = 8, now = new Date()): { start: string; count: number }[] {
  const monday = new Date(now)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  const out = Array.from({ length: weeks }, (_, i) => {
    const start = new Date(monday)
    start.setDate(start.getDate() - (weeks - 1 - i) * 7)
    return { from: start.getTime(), start: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`, count: 0 }
  })
  for (const s of slips) {
    if (s.data.habitId !== habitId) continue
    const at = new Date(s.createdAt).getTime()
    for (let i = out.length - 1; i >= 0; i--) {
      if (at >= out[i].from) {
        if (i < out.length - 1 || at < out[i].from + 7 * DAY_MS) out[i].count++
        break
      }
    }
  }
  return out.map(({ start, count }) => ({ start, count }))
}
