import { describe, expect, it } from 'vitest'
import type { Item } from '../../lib/types'
import { daySummary, justNow, type TimelineInput } from './timelineLogic'

const at = (h: number, m = 0, day = 3) => new Date(2026, 11, day, h, m).toISOString()
const it_ = <T,>(id: string, owner: string, data: T, createdAt: string): Item<T> => ({ id, kind: 'x', owner, visibility: 'shared', data, createdAt, updatedAt: createdAt })

const input = (): TimelineInput => ({
  meals: [it_('m1', 'a', { date: '2026-12-03', slot: 'lunch', text: 'Noodles', who: 'a' } as never, at(12))],
  poops: [],
  water: [it_('w1', 'a', { ml: 250 }, at(23, 30, 2)), it_('w2', 'a', { ml: 500 }, at(9)), it_('w3', 'b', { ml: 300 }, at(9))],
  sleeps: [it_('s1', 'a', { start: at(23, 50, 2), end: at(7, 20) }, at(23, 50, 2))],
  moods: [it_('md', 'a', { level: 4, note: '' } as never, at(10))],
  statuses: [],
  moments: [],
  todos: [],
  choreDones: [it_('c1', 'a', { title: 'Dishes', points: 2 } as never, at(13))],
  expenses: [it_('e1', 'b', { amount: 1200, note: 'Lunch', category: 'Food', paidBy: 'a', split: 'equal', date: '2026-12-03' } as never, at(12))],
  memories: [],
  checkins: [],
  loveTaps: [],
  waterGoal: () => 2000,
  money: (c) => `RM ${c / 100}`,
})

describe('day report', () => {
  it('lists the last few hours newest first, across midnight', () => {
    const list = justNow(input(), 'a', new Date(2026, 11, 3, 1, 0).getTime(), 3)
    expect(list.map((e) => e.key)).toEqual(['bed-s1', 'water-w1'])
  })
  it('only shows that person', () => {
    const list = justNow(input(), 'b', new Date(2026, 11, 3, 10, 0).getTime(), 3)
    expect(list.map((e) => e.key)).toEqual(['water-w3'])
  })
  it('sums one day for one person', () => {
    const s = daySummary(input(), 'a', '2026-12-03')
    expect(s).toMatchObject({ meals: 1, waterMl: 500, sleptMin: 450, chores: 1, points: 2, spent: 1200, mood: 4 })
  })
})
