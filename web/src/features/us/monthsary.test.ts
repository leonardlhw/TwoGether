import { describe, expect, it } from 'vitest'
import { monthsTogetherOn } from './milestoneLogic'

describe('month-versary', () => {
  it('is only on the exact date', () => {
    expect(monthsTogetherOn('2026-06-01', '2026-12-01')).toEqual({ total: 6, years: 0, months: 6 })
    expect(monthsTogetherOn('2026-06-01', '2026-12-02')).toBeNull()
    expect(monthsTogetherOn('2026-06-01', '2026-11-30')).toBeNull()
  })
  it('says years and months', () => {
    expect(monthsTogetherOn('2025-11-15', '2026-12-15')).toEqual({ total: 13, years: 1, months: 1 })
    expect(monthsTogetherOn('2024-12-15', '2026-12-15')).toEqual({ total: 24, years: 2, months: 0 })
  })
  it('uses the last day of short months', () => {
    expect(monthsTogetherOn('2026-01-31', '2026-02-28')).toEqual({ total: 1, years: 0, months: 1 })
    expect(monthsTogetherOn('2026-01-31', '2026-04-30')).toEqual({ total: 3, years: 0, months: 3 })
    expect(monthsTogetherOn('2026-01-31', '2026-03-30')).toBeNull()
  })
  it('not on the first day, nor before we start', () => {
    expect(monthsTogetherOn('2026-12-01', '2026-12-01')).toBeNull()
    expect(monthsTogetherOn(null, '2026-12-01')).toBeNull()
  })
})
