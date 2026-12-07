import { describe, expect, it } from 'vitest'
import { personProgress, progress } from './closerLogic'

const check = (owner: string, slot: string, day = '2026-12-07') => ({ id: Math.random().toString(), kind: 'daily_check', owner, visibility: 'shared', data: { day, slot }, createdAt: '', updatedAt: '' }) as never

describe('getting closer', () => {
  const list = [check('a', 'morning'), check('a', 'afternoon'), check('b', 'morning', '2026-12-06')]
  it('moves only the one who checked in', () => {
    expect(personProgress(list, 'a', '2026-12-07')).toBeCloseTo(2 / 3)
    expect(personProgress(list, 'b', '2026-12-07')).toBe(0) // yesterday doesn't count
  })
  it('the distance still counts both of us', () => expect(progress(list, ['a', 'b'], '2026-12-07')).toBeCloseTo(2 / 6))
})
