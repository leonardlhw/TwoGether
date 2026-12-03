import { describe, expect, it } from 'vitest'
import { balances, movements, personTotals, type AccountData, type TransferData } from './accounts'
import type { Item } from './types'

const item = <T,>(id: string, kind: string, owner: string, data: T, createdAt = '2026-12-01T00:00:00Z'): Item<T> => ({ id, kind, owner, visibility: 'shared', data, createdAt, updatedAt: createdAt })
const acc = (id: string, owner: string, start: number, type = 'Bank') => item<AccountData>(id, 'account', owner, { name: id, type, start })

describe('accounts', () => {
  const accounts = [acc('bank', 'a', 100_00), acc('tng', 'a', 0, 'E-wallet'), acc('card', 'a', -50_00, 'Credit card'), acc('hers', 'b', 20_00)]
  const expenses = [
    item('e1', 'expense', 'a', { amount: 12_00, note: 'Lunch', category: 'Food', paidBy: 'a', split: 'equal' as const, date: '2026-12-02', accountId: 'tng' }),
    item('e2', 'expense', 'a', { amount: 30_00, note: '', category: 'Home', paidBy: 'a', split: 'equal' as const, date: '2026-12-01', accountId: 'card' }),
    item('e3', 'expense', 'a', { amount: 5_00, note: '', category: 'Food', paidBy: 'a', split: 'equal' as const, date: '2026-12-01' }),
  ]
  const incomes = [item('i1', 'income', 'a', { amount: 1000_00, note: '', category: 'Salary', date: '2026-12-01', accountId: 'bank' })]
  const transfers = [
    item<TransferData>('t1', 'transfer', 'a', { from: 'bank', to: 'tng', amount: 50_00, date: '2026-12-02', note: '' }),
    item<TransferData>('t2', 'transfer', 'a', { from: null, to: 'bank', amount: -3_00, date: '2026-12-03', note: '' }),
    item<TransferData>('t3', 'transfer', 'a', { from: 'bank', to: 'hers', amount: 10_00, date: '2026-12-03', note: '' }),
  ]

  it('adds up each account from its start, spending, income, transfers and corrections', () => {
    const b = balances(accounts, expenses, incomes, transfers)
    expect(b.get('bank')).toBe(100_00 + 1000_00 - 50_00 - 3_00 - 10_00)
    expect(b.get('tng')).toBe(50_00 - 12_00)
    expect(b.get('card')).toBe(-80_00)
    expect(b.get('hers')).toBe(30_00)
  })

  it('splits what each person has from what they owe on credit cards', () => {
    const b = balances(accounts, expenses, incomes, transfers)
    expect(personTotals(accounts, b, 'a')).toEqual({ have: 1037_00 + 38_00, owe: 80_00, net: 1037_00 + 38_00 - 80_00 })
    expect(personTotals(accounts, b, 'b').net).toBe(30_00)
  })

  it('lists one account’s history, newest first, with the direction of each transfer', () => {
    const m = movements('bank', expenses, incomes, transfers, (id) => id)
    expect(m.map((x) => [x.what, x.amount])).toEqual([
      ['fix', -3_00],
      ['transfer', -10_00],
      ['transfer', -50_00],
      ['income', 1000_00],
    ].sort(() => 0))
    expect(m.find((x) => x.id === 't1')?.label).toBe('→ tng')
  })
})
