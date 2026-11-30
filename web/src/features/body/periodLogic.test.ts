import { describe, expect, it } from 'vitest'
import { cycleInfo } from './periodLogic'

const p = (start: string, end: string | null = null) => ({ id: start, kind: 'period', owner: 'a', visibility: 'shared' as const, data: { start, end }, createdAt: '', updatedAt: '' })

describe('period cycle', () => {
  it('predicts from the average cycle and knows the day', () => {
    const list = [p('2026-09-01', '2026-09-05'), p('2026-09-29', '2026-10-03'), p('2026-10-29', '2026-11-02')]
    const info = cycleInfo(list, 'a', '2026-11-20')
    expect(info.cycle).toBe(29)
    expect(info.length).toBe(5)
    expect(info.next).toBe('2026-11-27')
    expect(info.daysUntilNext).toBe(7)
    expect(info.dayOfPeriod).toBeNull()
  })
  it('counts days while on it, with defaults for a first log', () => {
    const info = cycleInfo([p('2026-11-28')], 'a', '2026-11-30')
    expect(info.dayOfPeriod).toBe(3)
    expect(info.cycle).toBe(28)
    expect(info.next).toBe('2026-12-26')
  })
})
