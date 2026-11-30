import { describe, expect, it } from 'vitest'
import { slipsByWeek } from './habitLogic'

const slip = (at: string, habitId = 'h') => ({ id: at, kind: 'habit_slip', owner: 'a', visibility: 'shared' as const, data: { habitId, habitTitle: '', note: '' }, createdAt: new Date(at).toISOString(), updatedAt: '' })

describe('habit slips by week', () => {
  it('counts each week Monday to Sunday', () => {
    const now = new Date('2026-11-30T12:00:00') // a Monday
    const weeks = slipsByWeek('h', [slip('2026-11-30T09:00:00'), slip('2026-11-29T22:00:00'), slip('2026-11-24T10:00:00'), slip('2026-11-24T11:00:00', 'other'), slip('2026-10-01T10:00:00')], 3, now)
    expect(weeks).toEqual([
      { start: '2026-11-16', count: 0 },
      { start: '2026-11-23', count: 2 },
      { start: '2026-11-30', count: 1 },
    ])
  })
})
