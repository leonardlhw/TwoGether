import { describe, expect, it } from 'vitest'
import { choreStatus, weekPoints } from './choresLogic'

const chore = (data: object) => ({ id: 'c', kind: 'chore', owner: 'a', visibility: 'shared' as const, data: { title: 'x', emoji: '🧽', points: 2, every: 'daily', ...data } as never, createdAt: '', updatedAt: '' })
const done = (day: string, owner: string, by?: string) => ({ id: day + owner, kind: 'chore_done', owner, visibility: 'shared' as const, data: { choreId: 'c', title: 'x', points: 2, by }, createdAt: new Date(`${day}T10:00:00`).toISOString(), updatedAt: '' })

describe('chores', () => {
  it('gives the points to whoever did it, or both', () => {
    const p = weekPoints([done('2026-12-01', 'a'), done('2026-12-01', 'a', 'b'), done('2026-12-02', 'b', 'both')], ['a', 'b'], '2026-11-30')
    expect(p).toEqual({ a: 4, b: 4 })
  })
  it('knows when certain-day and every-few-days chores are due', () => {
    // 2026-12-01 is a Tuesday
    expect(choreStatus(chore({ every: 'days', days: [2, 5] }), [], '2026-12-01').due).toBe(true)
    expect(choreStatus(chore({ every: 'days', days: [5] }), [], '2026-12-01').next).toBe('2026-12-04')
    expect(choreStatus(chore({ every: 'interval', interval: 3 }), [done('2026-11-29', 'a')], '2026-12-01').due).toBe(false)
    expect(choreStatus(chore({ every: 'interval', interval: 3 }), [done('2026-11-28', 'a')], '2026-12-01').due).toBe(true)
  })
  it('takes turns: whoever did not do it last', () => {
    expect(choreStatus(chore({ who: 'turns' }), [done('2026-11-30', 'a')], '2026-12-01', ['a', 'b']).turn).toBe('b')
    expect(choreStatus(chore({ who: 'turns' }), [done('2026-11-30', 'a', 'b')], '2026-12-01', ['a', 'b']).turn).toBe('a')
  })
  it('a few-times-a-day chore stays due until done that many times', () => {
    const c = chore({ timesPerDay: 3 })
    const d1 = { ...done('2026-12-01', 'a'), id: '1' }
    const d2 = { ...done('2026-12-01', 'a'), id: '2' }
    const d3 = { ...done('2026-12-01', 'a'), id: '3' }
    expect(choreStatus(c, [d1, d2], '2026-12-01')).toMatchObject({ due: true, timesToday: 2, timesNeeded: 3 })
    expect(choreStatus(c, [d1, d2, d3], '2026-12-01')).toMatchObject({ due: false, timesToday: 3 })
  })
})
