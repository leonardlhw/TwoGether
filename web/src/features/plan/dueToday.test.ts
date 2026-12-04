import { describe, expect, it } from 'vitest'
import { dueTodayCount } from './todoLogic'

const todo = (data: Record<string, unknown>) => ({ id: Math.random().toString(), kind: 'todo', owner: 'a', visibility: 'shared', data: { text: 'x', done: false, assignee: 'both', ...data }, createdAt: '', updatedAt: '' }) as never

describe('Plan tab badge', () => {
  const today = '2026-12-04'
  it('counts my and our open to-dos due today', () => {
    const list = [
      todo({ dueDate: today }),
      todo({ dueDate: today, assignee: 'a' }),
      todo({ dueDate: today, assignee: 'b' }), // my partner's
      todo({ dueDate: today, done: true }),
      todo({ dueDate: '2026-12-03' }), // overdue, not today
      todo({ dueDate: '2026-12-05' }),
      todo({}),
    ]
    expect(dueTodayCount(list, 'a', today)).toBe(2)
  })
  it('is 0 before the list loads', () => expect(dueTodayCount(null, 'a', today)).toBe(0))
})
