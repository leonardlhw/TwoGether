import { describe, expect, it } from 'vitest'
import { planTotals, savingShares, sortPlans, splitPct, type MoneyPlanData } from './moneyPlan'
import type { Item } from './types'

const plan = (id: string, owner: string, data: Partial<MoneyPlanData>): Item<MoneyPlanData> => ({
  id,
  kind: 'money_plan',
  owner,
  visibility: 'shared',
  data: { type: 'out', amount: 0, note: '', category: 'Other', ...data },
  createdAt: `2026-12-0${id.length}T00:00:00Z`,
  updatedAt: '',
})

describe('money plans', () => {
  const list = [
    plan('a', 'me', { type: 'in', amount: 50_00, approx: true, due: '2026-12-10' }),
    plan('bb', 'me', { type: 'out', amount: 300_00, due: '2026-12-05' }),
    plan('ccc', 'me', { type: 'out', amount: null }),
    plan('dddd', 'her', { type: 'in', amount: 20_00 }),
  ]

  it('adds up what I expect to collect and spend, and says when some are guesses', () => {
    expect(planTotals(list, 'me')).toEqual({ in: 50_00, out: 300_00, inCount: 1, outCount: 2, inUnsure: true, outUnsure: true })
    expect(planTotals(list).in).toBe(70_00)
    expect(planTotals(list, 'her').inUnsure).toBe(false)
  })

  it('lists the soonest first and undated last', () => {
    expect(sortPlans(list).map((p) => p.id)).toEqual(['bb', 'a', 'ccc', 'dddd'])
  })

  it('splits a month’s saving between us', () => {
    expect(savingShares([{ id: 'me', income: 3000, spent: 1000 }, { id: 'her', income: 2000, spent: 1500 }])).toEqual([
      { id: 'me', saved: 2000, pct: 80 },
      { id: 'her', saved: 500, pct: 20 },
    ])
    // One of us spent more than came in: the other saved it all.
    expect(savingShares([{ id: 'me', income: 1000, spent: 0 }, { id: 'her', income: 0, spent: 300 }]).map((s) => s.pct)).toEqual([100, 0])
    expect(savingShares([{ id: 'me', income: 0, spent: 0 }, { id: 'her', income: 0, spent: 0 }]).map((s) => s.pct)).toEqual([0, 0])
  })

  it('turns two amounts into percentages that add to 100', () => {
    expect(splitPct(1, 2)).toEqual([33, 67])
    expect(splitPct(0, 0)).toEqual([50, 50])
    expect(splitPct(-5, 10)).toEqual([0, 100])
  })
})
