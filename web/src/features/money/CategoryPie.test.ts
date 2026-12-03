import { describe, expect, it } from 'vitest'
import { categorySlices } from './CategoryPie'

const e = (category: string, amount: number, paidBy = 'a', date = '2026-12-02') => ({ id: category + amount, kind: 'expense', owner: paidBy, visibility: 'shared' as const, createdAt: '', updatedAt: '', data: { amount, note: '', category, paidBy, split: 'equal' as const, date } })

describe('category pie', () => {
  it('adds up the month by category, biggest first, without settle-ups or other months', () => {
    const r = categorySlices([e('Food', 300), e('Home', 500), e('Food', 100), e('Settle up', 999), e('Food', 50, 'a', '2026-11-30')], '2026-12')
    expect(r.total).toBe(900)
    expect(r.slices).toEqual([{ name: 'Home', cents: 500, color: 1 }, { name: 'Food', cents: 400, color: 2 }])
  })
  it('only counts what one person paid, when asked', () => {
    expect(categorySlices([e('Food', 300, 'a'), e('Home', 500, 'b')], '2026-12', 'b').slices.map((s) => s.name)).toEqual(['Home'])
  })
  it('keeps each category’s colour from both of us when looking at one person', () => {
    const list = [e('Home', 500, 'a'), e('Food', 400, 'b'), e('Gifts', 50, 'b')]
    expect(categorySlices(list, '2026-12', 'b').slices).toEqual([{ name: 'Food', cents: 400, color: 2 }, { name: 'Gifts', cents: 50, color: 3 }])
  })
  it('folds the small ones into Other past six', () => {
    const list = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((c, i) => e(c, 700 - i * 100))
    const r = categorySlices(list, '2026-12')
    expect(r.slices.length).toBe(6)
    expect(r.slices[5]).toEqual({ name: 'Other', cents: 200 + 100, color: 0 })
  })
})
