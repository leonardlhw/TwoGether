import { describe, expect, it } from 'vitest'
import { accountOwnerOf, unassigned } from './accounts'

const item = (owner: string, data: Record<string, unknown>) => ({ id: Math.random().toString(), kind: 'x', owner, visibility: 'shared', data, createdAt: '', updatedAt: '' }) as never
const acc = (owner: string, archived = false) => item(owner, { name: 'Bank', type: 'Bank', start: 0, archived })

describe('records not in any account', () => {
  it('spending belongs to whoever paid, "just mine" to the owner', () => {
    expect(accountOwnerOf(item('a', { split: 'equal', paidBy: 'b' }))).toBe('b')
    expect(accountOwnerOf(item('a', { split: 'personal', paidBy: 'b' }))).toBe('a')
    expect(accountOwnerOf(item('a', { amount: 1, date: '2026-12-01' }))).toBe('a') // income
  })
  it('lists this month’s records of mine without an account', () => {
    const list = [
      item('a', { amount: 100, date: '2026-12-02' }),
      item('a', { amount: 200, date: '2026-12-03', accountId: 'x' }),
      item('a', { amount: 300, date: '2026-11-30' }),
      item('b', { amount: 400, date: '2026-12-03' }),
    ]
    expect(unassigned(list, [acc('a')], 'a', '2026-12').map((r: { data: { amount: number } }) => r.data.amount)).toEqual([100])
  })
  it('says nothing to someone without accounts (or only archived ones)', () => {
    const list = [item('a', { amount: 100, date: '2026-12-02' })]
    expect(unassigned(list, [], 'a', '2026-12')).toEqual([])
    expect(unassigned(list, [acc('a', true)], 'a', '2026-12')).toEqual([])
  })
})
