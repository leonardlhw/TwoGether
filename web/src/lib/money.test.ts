import { describe, expect, it } from 'vitest'
import { freeTogether } from './freeTime'
import {
  balance,
  billType,
  monthlyAmount,
  nextRecurringDate,
  type BillData,
  formatMoney,
  lastMonths,
  monthlyTotals,
  monthSpending,
  parseAmount,
  personMonth,
  SETTLE_UP,
  shiftMonth,
  type ExpenseData,
  type IncomeData,
} from './money'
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

function income(owner: string, amount: number, date: string): Item<IncomeData> {
  return { id: String(n++), kind: 'income', owner, visibility: 'shared', data: { amount, note: '', category: 'Salary', date }, createdAt: '', updatedAt: '' }
}

describe('income and spending stats', () => {
  const expenses = [
    expense({ amount: 3000, paidBy: 'a', date: '2026-11-02' }),
    expense({ amount: 1000, paidBy: 'b', date: '2026-11-03', split: 'personal' }),
    expense({ amount: 500, paidBy: 'b', date: '2026-11-04', category: SETTLE_UP, split: 'other' }),
    expense({ amount: 700, paidBy: 'a', date: '2026-10-20' }),
  ]
  const incomes = [income('a', 200000, '2026-11-01'), income('b', 150000, '2026-11-25'), income('a', 10000, '2026-10-05')]

  it('counts what each person earned and paid in a month, ignoring settle-ups', () => {
    expect(personMonth(expenses, incomes, 'a', '2026-11')).toEqual({ income: 200000, spent: 3000 })
    expect(personMonth(expenses, incomes, 'b', '2026-11')).toEqual({ income: 150000, spent: 1000 })
  })

  it('totals both of us per month', () => {
    expect(monthlyTotals(expenses, incomes, ['2026-10', '2026-11'])).toEqual([
      { month: '2026-10', income: 10000, spent: 700 },
      { month: '2026-11', income: 350000, spent: 4000 },
    ])
  })

  it('lists and moves months across a year end', () => {
    expect(lastMonths('2026-02-15', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  })
})

import { eventsOn, occursOn } from './freeTime'

describe('repeating events', () => {
  const classes = { title: 'Class', date: '2026-11-02', start: '09:00', end: '12:00', who: 'a', repeat: 'weekly' as const, until: '2026-12-31' }

  it('happens every week on the same weekday, from its first day until its end', () => {
    expect(occursOn(classes, '2026-11-02')).toBe(true)
    expect(occursOn(classes, '2026-11-30')).toBe(true)
    expect(occursOn(classes, '2026-11-03')).toBe(false)
    expect(occursOn(classes, '2026-10-26')).toBe(false) // before it starts
    expect(occursOn(classes, '2027-01-04')).toBe(false) // after it ends
    expect(occursOn({ ...classes, repeat: undefined }, '2026-11-09')).toBe(false) // one-off
  })

  it('counts weekly events when finding free time, and lists a day in order', () => {
    const items = [
      { id: '2', data: { title: 'Gym', date: '2026-11-30', start: '19:00', end: '20:00', who: 'b' } },
      { id: '1', data: classes },
    ]
    expect(eventsOn(items, '2026-11-30').map((i) => i.id)).toEqual(['1', '2'])
    expect(freeTogether(items.map((i) => i.data), '2026-11-30')).toEqual([
      { start: '08:00', end: '09:00' },
      { start: '12:00', end: '19:00' },
      { start: '20:00', end: '23:00' },
    ])
  })
})

describe('recurring records', () => {
  const base: BillData = { name: 'Lunch', amount: 1200, category: 'Food', day: 1, split: 'personal', paidBy: 'a', active: true, from: '' }
  it('finds the next weekly day', () => {
    // 2026-12-01 is a Tuesday.
    expect(nextRecurringDate({ ...base, repeat: 'weekly', weekdays: [0] }, '2026-12-01')).toBe('2026-12-06')
    expect(nextRecurringDate({ ...base, repeat: 'weekly', weekdays: [1, 2, 3, 4, 5] }, '2026-12-01')).toBe('2026-12-01')
    expect(nextRecurringDate({ ...base, repeat: 'weekly', weekdays: [1, 2, 3, 4, 5], start: '2026-12-02' }, '2026-12-01')).toBe('2026-12-02')
    expect(nextRecurringDate({ ...base, repeat: 'weekly', weekdays: [] }, '2026-12-01')).toBeNull()
  })
  it('keeps old monthly bills working', () => {
    expect(nextRecurringDate({ ...base, day: 10, from: '2026-12' }, '2026-12-01')).toBe('2026-12-10')
    expect(billType(base)).toBe('expense')
  })
  it('estimates a month', () => {
    expect(monthlyAmount({ ...base, repeat: 'weekly', weekdays: [0, 6] })).toBe(10400)
    expect(monthlyAmount({ ...base, day: 10 })).toBe(1200)
  })
})
