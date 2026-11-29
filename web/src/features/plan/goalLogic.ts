import { daysBetween } from '../../lib/dates'
import type { ISODate } from '../../lib/types'

export type GoalKind = 'count' | 'money'

export interface GoalData {
  title: string
  target: number
  current: number
  unit: string
  /** Added later; older goals have none of these. */
  emoji?: string
  kind?: GoalKind
  deadline?: ISODate | null
  /** 'both', or a member id. */
  who?: string
  /** Who last moved it forward. */
  lastBy?: string
}

export interface GoalIdea {
  emoji: string
  title: string
  kind: GoalKind
  target: number
  unit: string
}

/** Starting points, so a goal is two taps away. */
export const IDEAS: GoalIdea[] = [
  { emoji: '✈️', title: 'Save for a trip', kind: 'money', target: 3000, unit: '' },
  { emoji: '🍳', title: 'Cook at home together', kind: 'count', target: 10, unit: 'times' },
  { emoji: '🏃', title: 'Exercise together', kind: 'count', target: 20, unit: 'times' },
  { emoji: '💑', title: 'Date nights', kind: 'count', target: 4, unit: 'dates' },
  { emoji: '📚', title: 'Read books', kind: 'count', target: 12, unit: 'books' },
  { emoji: '🎬', title: 'Watch movies together', kind: 'count', target: 10, unit: 'movies' },
  { emoji: '🏠', title: 'Save for our home', kind: 'money', target: 20000, unit: '' },
  { emoji: '🌱', title: 'No takeaway weeks', kind: 'count', target: 4, unit: 'weeks' },
]

export const EMOJIS = ['🎯', '✈️', '🍳', '🏃', '💑', '📚', '🎬', '🏠', '💰', '🌱', '🎁', '💪', '🧘', '🐾', '🚗', '💍']

export function isDone(g: GoalData): boolean {
  return g.current >= g.target
}

export function percent(g: GoalData): number {
  return g.target > 0 ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0
}

/**
 * How the goal stands against its deadline: days left, and how much is needed per week
 * to finish on time. Null when there is no deadline or it is already reached.
 */
export function pace(g: GoalData, today: ISODate): { daysLeft: number; perWeek: number } | null {
  if (!g.deadline || isDone(g)) return null
  const daysLeft = daysBetween(today, g.deadline)
  const remaining = g.target - g.current
  const weeks = Math.max(daysLeft, 1) / 7
  return { daysLeft, perWeek: remaining / Math.max(weeks, 1) }
}
