import { describe, expect, it } from 'vitest'
import { daysBetween, daysLeftLabel, formatDate, formatLongDate, nextYearly, ordinal, timeAgo, timeKey, todayISO } from './dates'

describe('daysBetween', () => {
  it('counts calendar days, including across a leap day', () => {
    expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2)
    expect(daysBetween('2023-02-14', '2026-11-28')).toBe(1383)
    expect(daysBetween('2026-11-28', '2026-11-28')).toBe(0)
  })

  it('is not shifted by daylight saving changes', () => {
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2)
    expect(daysBetween('2026-10-31', '2026-11-02')).toBe(2)
  })
})

describe('nextYearly', () => {
  it('finds this year when the date is still ahead', () => {
    expect(nextYearly('2023-12-24', '2026-11-28')).toEqual({ date: '2026-12-24', years: 3 })
  })

  it('counts today as the next occurrence', () => {
    expect(nextYearly('2023-11-28', '2026-11-28')).toEqual({ date: '2026-11-28', years: 3 })
  })

  it('moves to next year when the date has passed', () => {
    expect(nextYearly('2023-02-14', '2026-11-28')).toEqual({ date: '2027-02-14', years: 4 })
  })

  it('celebrates 29 February on the 28th in non-leap years', () => {
    expect(nextYearly('2020-02-29', '2026-11-28')).toEqual({ date: '2027-02-28', years: 7 })
    expect(nextYearly('2020-02-29', '2027-12-01')).toEqual({ date: '2028-02-29', years: 8 })
  })
})

describe('labels', () => {
  it('describes days left', () => {
    expect(daysLeftLabel(0)).toBe('Today')
    expect(daysLeftLabel(1)).toBe('Tomorrow')
    expect(daysLeftLabel(12)).toBe('In 12 days')
  })

  it('adds the year only when it is not this year', () => {
    expect(formatDate('2026-12-20', '2026-11-28')).toBe('20 Dec')
    expect(formatDate('2027-02-14', '2026-11-28')).toBe('14 Feb 2027')
    expect(formatLongDate('2023-02-14')).toBe('14 Feb 2023')
  })

  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th',
    ])
  })

  it('says how long ago something happened', () => {
    const now = new Date(2026, 10, 28, 15, 0)
    expect(timeAgo(new Date(2026, 10, 28, 14, 59, 30).toISOString(), now)).toBe('just now')
    expect(timeAgo(new Date(2026, 10, 28, 14, 55).toISOString(), now)).toBe('5 min ago')
    expect(timeAgo(new Date(2026, 10, 28, 12, 0).toISOString(), now)).toBe('3 h ago')
    expect(timeAgo(new Date(2026, 10, 27, 9, 0).toISOString(), now)).toBe('yesterday')
    expect(timeAgo(new Date(2026, 10, 24, 9, 0).toISOString(), now)).toBe('4 days ago')
  })

  it("uses this device's calendar date for today", () => {
    expect(todayISO(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
  })
})

describe('timeKey', () => {
  it('sorts server times correctly as text', () => {
    expect(timeKey('2026-12-01T04:22:15.87Z')).toBe('2026-12-01T04:22:15.870Z')
    expect(timeKey('2026-12-01T04:22:15Z')).toBe('2026-12-01T04:22:15.000Z')
    expect(timeKey('2026-12-01T04:22:15.871Z')).toBe('2026-12-01T04:22:15.871Z')
    expect(timeKey('2026-12-01T04:22:15.87Z') < timeKey('2026-12-01T04:22:15.871Z')).toBe(true)
    expect(timeKey('')).toBe('')
  })
})

describe('today, yesterday and tomorrow', () => {
  it('says the word instead of the date', async () => {
    const { formatDate, relativeDay } = await import('./dates')
    expect(formatDate('2026-12-02', '2026-12-02')).toBe('Today')
    expect(formatDate('2026-12-01', '2026-12-02')).toBe('Yesterday')
    expect(formatDate('2026-12-03', '2026-12-02')).toBe('Tomorrow')
    expect(formatDate('2026-12-05', '2026-12-02')).toBe('5 Dec')
    expect(formatDate('2026-12-02', '2026-12-02', { relative: false })).toBe('2 Dec')
    expect(relativeDay('2026-11-30', '2026-12-02')).toBeNull()
  })
})
