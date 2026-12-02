import { describe, expect, it } from 'vitest'
import type { Item } from '../../lib/types'
import { effectiveStatus, scheduleWindow, type StatusData, type StatusScheduleData } from './statusLogic'

// Tuesday 1 Dec 2026, this machine's local time.
const local = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()
/** Monday 30 Nov 2026 */
const nov30 = (h: number, m = 0) => new Date(2026, 10, 30, h, m).getTime()
const item = <T,>(id: string, owner: string, data: T, createdAt = '2026-11-01T00:00:00Z'): Item<T> => ({ id, kind: 'x', owner, visibility: 'shared', data, createdAt, updatedAt: createdAt })
const work: StatusScheduleData = { emoji: '💻', text: 'Working', textZh: '工作中', days: [1, 2, 3, 4, 5], from: '09:00', to: '18:00' }

describe('repeating statuses', () => {
  it('is on during its hours on its days only', () => {
    expect(scheduleWindow(work, local(1, 10))).not.toBeNull()
    expect(scheduleWindow(work, local(1, 18, 30))).toBeNull()
    expect(scheduleWindow(work, local(6, 10))).toBeNull() // Sunday
    expect(scheduleWindow({ ...work, active: false }, local(1, 10))).toBeNull()
  })
  it('runs past midnight', () => {
    const night: StatusScheduleData = { ...work, emoji: '😴', text: 'Sleeping', days: [1], from: '23:00', to: '07:00' } // Monday night
    expect(scheduleWindow(night, nov30(23, 30))).not.toBeNull() // Mon 30 Nov 23:30
    expect(scheduleWindow(night, local(1, 6))).not.toBeNull() // Tue 06:00, still Monday night
    expect(scheduleWindow(night, local(1, 23, 30))).toBeNull() // Tuesday night is not on
  })
})

describe('which status wins', () => {
  const schedules = [item('s', 'a', work)]
  const events = [item('e', 'a', { title: 'Lecture', date: '2026-12-01', start: '10:00', end: '12:00', who: 'a', status: { emoji: '📚', text: 'Studying', textZh: '学习中' } })]
  it('an event beats a schedule, and a schedule fills the rest', () => {
    expect(effectiveStatus([], schedules, events, 'a', local(1, 11))?.data.text).toBe('Studying')
    expect(effectiveStatus([], schedules, events, 'a', local(1, 14))?.data).toMatchObject({ text: 'Working', auto: 'schedule' })
    expect(effectiveStatus([], schedules, events, 'b', local(1, 11))).toBeNull()
  })
  it('a status set by hand wins, and "I\'m free" turns the auto one off', () => {
    const meeting = item<StatusData>('m', 'a', { emoji: '💼', text: 'In a meeting', textZh: '', until: null }, new Date(local(1, 13)).toISOString())
    expect(effectiveStatus([meeting], schedules, events, 'a', local(1, 14))?.data.text).toBe('In a meeting')
    const free = item<StatusData>('f', 'a', { emoji: '🙌', text: '', textZh: '', until: null }, new Date(local(1, 13)).toISOString())
    expect(effectiveStatus([free], schedules, events, 'a', local(1, 14))).toBeNull()
    // Said "free" yesterday: today's schedule still comes on.
    const old = item<StatusData>('o', 'a', { emoji: '🙌', text: '', textZh: '', until: null }, new Date(nov30(20)).toISOString())
    expect(effectiveStatus([old], schedules, events, 'a', local(1, 14))?.data.text).toBe('Working')
  })
})
