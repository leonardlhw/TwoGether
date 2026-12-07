import { describe, expect, it } from 'vitest'
import { balances, epfParts, movements, personTotals, splitEpf, type AccountData, type TransferData } from './accounts'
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
    expect(personTotals(accounts, b, 'a')).toEqual({ have: 1037_00 + 38_00, owe: 80_00, net: 1037_00 + 38_00 - 80_00, aside: 0 })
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

  it('leaves set-aside accounts (EPF) out of the total but keeps their balance', () => {
    const list = [acc('bank', 'a', 100_00), { ...acc('epf', 'a', 5000_00, 'EPF'), data: { name: 'EPF', type: 'EPF', start: 5000_00, excluded: true } }]
    const b = balances(list, [], [], [])
    expect(personTotals(list, b, 'a')).toEqual({ have: 100_00, owe: 0, net: 100_00, aside: 5000_00 })
  })

  it('moves a pay-back into my partner’s account, and names who sent money', () => {
    const settle = item('s1', 'expense', 'a', { amount: 20_00, note: 'Settle up', category: 'Settle up', paidBy: 'a', split: 'other' as const, date: '2026-12-03', accountId: 'bank', toAccountId: 'hers', toMember: 'b' })
    const sent = item<TransferData>('t9', 'transfer', 'a', { from: 'bank', to: null, toMember: 'b', amount: 5_00, date: '2026-12-03', note: '' })
    const b = balances(accounts, [settle], [], [sent])
    expect(b.get('bank')).toBe(100_00 - 20_00 - 5_00)
    expect(b.get('hers')).toBe(20_00 + 20_00)
    const people = (id: string) => (id === 'a' ? 'Alex' : 'Sam')
    expect(movements('hers', [settle], [], [sent], (id) => id, people)[0].label).toBe('← Alex')
    expect(movements('bank', [settle], [], [sent], (id) => id, people).find((m) => m.id === 't9')?.label).toBe('→ Sam')
  })

  it('records money got from my partner: out of their account (if picked), into mine, never a balance fix', () => {
    const people = (id: string) => (id === 'a' ? 'Alex' : 'Sam')
    const got = item<TransferData>('g1', 'transfer', 'a', { from: 'hers', to: 'bank', fromMember: 'b', amount: 7_00, date: '2026-12-04', note: 'Rent' })
    const gotCash = item<TransferData>('g2', 'transfer', 'a', { from: null, to: 'bank', fromMember: 'b', amount: 3_00, date: '2026-12-04', note: '' })
    const payback = item('p1', 'expense', 'a', { amount: 4_00, note: 'Settle up', category: 'Settle up', paidBy: 'b', split: 'other' as const, date: '2026-12-04', accountId: 'hers', toAccountId: 'bank', fromMember: 'b' })
    const b = balances(accounts, [payback], [], [got, gotCash])
    expect(b.get('bank')).toBe(100_00 + 7_00 + 3_00 + 4_00)
    expect(b.get('hers')).toBe(20_00 - 7_00 - 4_00)
    const mine = movements('bank', [payback], [], [got, gotCash], (id) => id, people)
    expect(mine.map((m) => [m.id, m.what, m.label])).toEqual(expect.arrayContaining([
      ['g1', 'transfer', '← Sam · Rent'],
      ['g2', 'transfer', '← Sam'],
      ['p1-in', 'transfer', '← Sam'],
    ]))
    expect(movements('hers', [], [], [got], (id) => id, people)[0].label).toBe('→ Alex · Rent')
  })

  it('splits money into EPF 75 / 15 / 10, takes it out of Flexible only, and fixes each part', () => {
    expect(splitEpf(1000_00)).toEqual({ retirement: 750_00, sejahtera: 150_00, flexible: 100_00 })
    expect(splitEpf(1)).toEqual({ retirement: 1, sejahtera: 0, flexible: 0 })
    const epf = item<AccountData>('epf', 'account', 'a', { name: 'EPF', type: 'EPF', start: 600_00, excluded: true, epf: { retirement: 400_00, sejahtera: 100_00, flexible: 100_00 } })
    const pay = item('i', 'income', 'a', { amount: 200_00, note: '', category: 'EPF', date: '2026-12-01', accountId: 'epf' })
    const out = item<TransferData>('t', 'transfer', 'a', { from: 'epf', to: 'bank', amount: 50_00, date: '2026-12-02', note: '' })
    const fix = item<TransferData>('f', 'transfer', 'a', { from: null, to: 'epf', amount: 10_00, date: '2026-12-03', note: '', parts: { retirement: 0, sejahtera: 10_00, flexible: 0 } })
    const parts = epfParts(epf, [], [pay], [out, fix])
    expect(parts).toEqual({ retirement: 550_00, sejahtera: 140_00, flexible: 70_00 })
    expect(balances([epf], [], [pay], [out, fix]).get('epf')).toBe(parts.retirement + parts.sejahtera + parts.flexible)
  })
})
