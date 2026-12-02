import { describe, expect, it } from 'vitest'
import type { Item } from '../../lib/types'
import { dayOdds, periodProblem, caringCount, cycleHistory, dayStatus, dayTip, daysLate, monthDays, pmsSoon, worstDay, type CareAskData, type CareData, type PeriodDayData } from './careLogic'
import type { PeriodData } from './periodLogic'

const item = <T,>(data: T, owner = 'her', id = Math.random().toString()): Item<T> =>
  ({ id, kind: 'x', owner, visibility: 'shared', data, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }) as Item<T>
const period = (start: string, end: string | null = null, owner = 'her') => item<PeriodData>({ start, end }, owner)
const feel = (date: string, symptoms: string[], owner = 'her') => item<PeriodDayData>({ date, symptoms, flow: null }, owner)

describe('period care', () => {
  it('finds the day cramps were worst before, once it has happened twice', () => {
    const periods = [period('2026-09-01', '2026-09-05'), period('2026-09-29', '2026-10-03'), period('2026-10-27', '2026-10-31')]
    expect(worstDay(periods, [feel('2026-09-02', ['cramps'])], 'her', 'cramps', '2026-11-20')).toBeNull()
    const days = [feel('2026-09-02', ['cramps', 'tired']), feel('2026-09-30', ['cramps']), feel('2026-10-27', ['cramps']), feel('2026-10-28', ['cramps'])]
    expect(worstDay(periods, days, 'her', 'cramps', '2026-11-20')).toBe(2)
    expect(worstDay(periods, days, 'him', 'cramps', '2026-11-20')).toBeNull()
  })

  it('lists past cycles newest first with their lengths', () => {
    const rows = cycleHistory([period('2026-09-01', '2026-09-05'), period('2026-09-29', '2026-10-02'), period('2026-10-27')], 'her')
    expect(rows).toMatchObject([
      { start: '2026-10-27', length: null, cycle: null },
      { start: '2026-09-29', length: 4, cycle: 28 },
      { start: '2026-09-01', length: 5, cycle: 28 },
    ])
  })

  it('says late only after a week past due', () => {
    const periods = [period('2026-10-01', '2026-10-05')]
    expect(daysLate(periods, 'her', 28, '2026-11-02')).toBe(0)
    expect(daysLate(periods, 'her', 28, '2026-11-07')).toBe(9)
    expect(daysLate([], 'her', 28, '2026-11-07')).toBe(0)
  })

  it('PMS time is the 1-3 days before', () => {
    expect([0, 1, 3, 4].map((n) => pmsSoon(n, false))).toEqual([false, true, true, false])
    expect(pmsSoon(2, true)).toBe(false)
    expect(pmsSoon(null, false)).toBe(false)
  })

  it('tips by day, day 4 onwards the same', () => {
    expect(dayTip(1)).toContain('Day 1')
    expect(dayTip(7)).toBe(dayTip(4))
  })

  it('counts care given: actions sent and requests finished', () => {
    const care = [item<CareData>({ action: 'drink', to: 'her', date: '2026-11-01' }, 'him'), item<CareData>({ action: 'hug', to: 'him', date: '2026-11-01' }, 'her')]
    const asks = [item<CareAskData>({ need: 'hotwater', date: '2026-11-01', answer: 'done' }), item<CareAskData>({ need: 'chocolate', date: '2026-11-01', answer: 'coming' })]
    expect(caringCount(care, asks, 'him')).toBe(2)
  })
})

describe('period calendar', () => {
  const periods = [period('2026-10-01', '2026-10-05'), period('2026-10-29', '2026-11-02')]
  const at = (date: string, today = '2026-11-10') => dayStatus(periods, 'her', date, today, 28, 5)

  it('marks logged days with their day number', () => {
    expect(at('2026-10-29')).toMatchObject({ kind: 'period', day: 1 })
    expect(at('2026-11-02')).toMatchObject({ kind: 'period', day: 5 })
    expect(at('2026-11-03').kind).toBeNull()
  })

  it('predicts the next periods and the PMS days before them', () => {
    // next start 28 days after 29 Oct = 26 Nov
    expect(at('2026-11-22').kind).toBeNull()
    expect(at('2026-11-23').kind).toBe('pms')
    expect(at('2026-11-26')).toMatchObject({ kind: 'predicted', day: 1 })
    expect(at('2026-11-30')).toMatchObject({ kind: 'predicted', day: 5 })
    expect(at('2026-12-01').kind).toBeNull()
    expect(at('2026-12-24')).toMatchObject({ kind: 'predicted', day: 1 })
  })

  it('never predicts in the past, and an ongoing period runs to today', () => {
    expect(at('2026-11-05').kind).toBeNull()
    const ongoing = [period('2026-11-08')]
    expect(dayStatus(ongoing, 'her', '2026-11-10', '2026-11-10', 28, 5)).toMatchObject({ kind: 'period', day: 3 })
    expect(dayStatus(ongoing, 'her', '2026-11-11', '2026-11-10', 28, 5).kind).toBeNull()
  })

  it('lays out a month Monday first', () => {
    const dec = monthDays(2026, 11) // 1 Dec 2026 is a Tuesday
    expect(dec[0]).toBeNull()
    expect(dec[1]).toBe('2026-12-01')
    expect(dec.length).toBe(1 + 31)
  })
})

describe('editing a past period', () => {
  const periods = [period('2026-10-01', '2026-10-05'), period('2026-10-29', '2026-11-02')]
  it('checks the dates', () => {
    expect(periodProblem(periods, 'her', '2026-10-02', '2026-10-06', '2026-11-10', periods[0].id)).toBeNull()
    expect(periodProblem(periods, 'her', '2026-10-05', '2026-10-03', '2026-11-10')).toBe('The end can’t be before the start.')
    expect(periodProblem(periods, 'her', '2026-11-20', null, '2026-11-10')).toBe('It can’t be in the future.')
    expect(periodProblem(periods, 'her', '2026-10-27', '2026-10-30', '2026-11-10', periods[0].id)).toBe('It overlaps another period.')
    expect(periodProblem(periods, 'him', '2026-10-27', '2026-10-30', '2026-11-10')).toBeNull()
  })
})

describe('day odds', () => {
  // 28-day cycles; last started 29 Oct, so the next is due 26 Nov and ovulation is around 12 Nov.
  const periods = [period('2026-09-03', '2026-09-07'), period('2026-10-01', '2026-10-05'), period('2026-10-29', '2026-11-02')]
  const odds = (date: string) => dayOdds(periods, 'her', date, '2026-11-05', 28, 5)

  it('logged period days are certain, and not fertile', () => {
    expect(odds('2026-10-30')).toMatchObject({ period: 100, pregnancy: 1, level: 'low' })
  })

  it('the fertile window peaks at ovulation', () => {
    expect(odds('2026-11-12')).toMatchObject({ pregnancy: 33, level: 'high', fromOvulation: 0 })
    expect(odds('2026-11-07')).toMatchObject({ pregnancy: 10, level: 'medium', fromOvulation: -5 })
    expect(odds('2026-11-20')).toMatchObject({ pregnancy: 2, level: 'low', fromOvulation: null })
  })

  it('the predicted start is likely, and less so further away', () => {
    expect(odds('2026-11-27').period).toBeGreaterThan(70)
    expect(odds('2026-11-20').period).toBeLessThan(10)
    expect(odds('2026-11-15').period).toBe(0)
  })
})

describe('her own prediction settings', () => {
  const periods = [period('2026-09-03', '2026-09-07'), period('2026-10-01', '2026-10-05'), period('2026-10-29', '2026-11-02')]
  it('moves the PMS days and the fertile window', async () => {
    const { pmsSoon } = await import('./careLogic')
    // next start 26 Nov: with 5 PMS days, 21 Nov is PMS; with the usual 3, it isn't
    expect(dayStatus(periods, 'her', '2026-11-21', '2026-11-05', 28, 5, 5).kind).toBe('pms')
    expect(dayStatus(periods, 'her', '2026-11-21', '2026-11-05', 28, 5).kind).toBeNull()
    expect(pmsSoon(5, false, 5)).toBe(true)
    // ovulation 12 days before (14 Nov) instead of 14 (12 Nov)
    expect(dayOdds(periods, 'her', '2026-11-14', '2026-11-05', 28, 5, { pmsDays: 3, luteal: 12 })).toMatchObject({ fromOvulation: 0, pregnancy: 33 })
  })
})
