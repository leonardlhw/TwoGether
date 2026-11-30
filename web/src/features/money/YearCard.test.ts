import { describe, expect, it } from 'vitest'
import { yearCategories, yearCsv } from './YearCard'

const e = (date: string, amount: number, category: string, note = '') => ({ id: date + amount, kind: 'expense', owner: 'a', visibility: 'shared' as const, data: { amount, note, category, paidBy: 'a', split: 'equal' as const, date }, createdAt: '', updatedAt: '' })

describe('money year', () => {
  it('adds up categories for the year, without settle-ups', () => {
    const list = [e('2026-01-02', 1000, 'Food'), e('2026-05-02', 500, 'Food'), e('2026-03-01', 2000, 'Home'), e('2025-12-31', 900, 'Food'), e('2026-02-01', 700, 'Settle up')]
    expect(yearCategories(list, '2026')).toEqual([{ category: 'Food', amount: 1500 }, { category: 'Home', amount: 2000 }].sort((a, b) => b.amount - a.amount))
  })
  it('writes a CSV with quotes where needed', () => {
    const csv = yearCsv(2026, [e('2026-01-02', 1234, 'Food', 'Dinner, "nice"')], [], () => 'Alex')
    expect(csv.split('\n')[1]).toBe('2026-01-02,Spending,12.34,Food,"Dinner, ""nice""",Alex,equal')
  })
})
