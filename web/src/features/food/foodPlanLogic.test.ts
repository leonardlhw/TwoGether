import { describe, expect, it } from 'vitest'
import type { Item } from '../../lib/types'
import { dayFor, groupOf, upcomingPlans, type FoodPlanData } from './foodPlanLogic'

const plan = (day: string, done = false, what = 'x'): Item<FoodPlanData> =>
  ({ id: what, kind: 'food_plan', owner: 'a', visibility: 'shared', createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '', data: { what, where: '', when: 'date', day, slot: null, done } }) as Item<FoodPlanData>

describe('plan to eat', () => {
  it('turns "when" into a day', () => {
    // 2 Dec 2026 is a Wednesday
    expect(dayFor('now', '', '2026-12-02')).toBe('2026-12-02')
    expect(dayFor('tomorrow', '', '2026-12-02')).toBe('2026-12-03')
    expect(dayFor('weekend', '', '2026-12-02')).toBe('2026-12-05')
    expect(dayFor('weekend', '', '2026-12-06')).toBe('2026-12-06')
    expect(dayFor('date', '2026-12-25', '2026-12-02')).toBe('2026-12-25')
    expect(dayFor('someday', '', '2026-12-02')).toBe('')
  })

  it('groups and orders what is still to do', () => {
    const today = '2026-12-02'
    expect(groupOf(plan('2026-12-01').data, today)).toBe('missed')
    expect(groupOf(plan('').data, today)).toBe('someday')
    const list = upcomingPlans([plan('', false, 'someday'), plan('2026-12-05', false, 'sat'), plan('2026-12-02', false, 'today'), plan('2026-12-02', true, 'eaten'), plan('2026-12-03', false, 'tmr')], today)
    expect(list.map((p) => p.data.what)).toEqual(['today', 'tmr', 'sat', 'someday'])
  })
})
