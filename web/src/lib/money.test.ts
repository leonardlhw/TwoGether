import { describe, expect, it } from 'vitest'
import { freeTogether } from './freeTime'
import { balance, formatMoney, monthSpending, parseAmount, SETTLE_UP, type ExpenseData } from './money'
import type { Item } from './types'

let n = 0
function expense(data: Partial<ExpenseData>): Item<ExpenseData> {
  const full: ExpenseData = { amount: 0, note: '', category: 'Food', paidBy: 'a', split: 'equal', date: '2026-11-10', ...data }
  return { id: String(n++), kind: 'expense', owner: full.paidBy, visibility: 'shared', data: full, createdAt: '', updatedAt: '' }
}

describe('balance', () => {
  it('adds up who owes whom, and a settle-up clears it', () => {
    const list = [
      expense({ amount: 4000, paidBy: 'a', split: 'equal' }), // b owes a 20
      expense({ amount: 1000, paidBy: 'b', split: 'other' }), // a owes b 10
      expense({ amount: 9999, paidBy: 'a', split: 'personal' }), // nobody owes
    ]
    expect(balance(list, 'a', 'b')).toBe(1000)
    expect(balance(list, 'b', 'a')).toBe(-1000)
    list.push(expense({ amount: 1000, paidBy: 'b', split: 'other', category: SETTLE_UP }))
    expect(balance(list, 'a', 'b')).toBe(0)
  })
})

describe('monthSpending', () => {
  it('counts shared spending of that month only, biggest category first', () => {
    const list = [
      expense({ amount: 3000, category: 'Food' }),
      expense({ amount: 5000, category: 'Dates' }),
      expense({ amount: 1000, category: 'Food' }),
      expense({ amount: 7000, category: 'Food', split: 'personal' }),
      expense({ amount: 2000, category: SETTLE_UP, split: 'other' }),
      expense({ amount: 6000, category: 'Food', date: '2026-10-30' }),
    ]
    expect(monthSpending(list, '2026-11')).toEqual({ total: 9000, categories: [['Dates', 5000], ['Food', 4000]] })
  })
})

describe('amounts', () => {
  it('parses and formats', () => {
    expect(parseAmount('12.5')).toBe(1250)
    expect(parseAmount('12,50')).toBe(1250)
    expect(parseAmount('RM 8')).toBe(800)
    expect(parseAmount('0')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(formatMoney(1250, 'RM')).toBe('RM 12.50')
    expect(formatMoney(-500, 'RM')).toBe('−RM 5.00')
  })
})

describe('freeTogether', () => {
  it('finds gaps when neither of us is busy', () => {
    const events = [
      { title: 'Class', date: '2026-11-28', start: '09:00', end: '12:00', who: 'a' },
      { title: 'Work', date: '2026-11-28', start: '10:00', end: '18:00', who: 'b' },
      { title: 'Gym', date: '2026-11-28', start: '19:00', end: '20:00', who: 'a' },
      { title: 'Other day', date: '2026-11-29', start: '08:00', end: '23:00', who: 'b' },
    ]
    expect(freeTogether(events, '2026-11-28')).toEqual([
      { start: '08:00', end: '09:00' },
      { start: '18:00', end: '19:00' },
      { start: '20:00', end: '23:00' },
    ])
    expect(freeTogether([], '2026-11-28')).toEqual([{ start: '08:00', end: '23:00' }])
  })
})
