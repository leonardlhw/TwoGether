import { describe, expect, it } from 'vitest'
import type { CountdownData, Item, Space } from './types'
import { upcomingDates } from './upcoming'

const space: Space = {
  name: 'Us',
  startDate: '2023-02-14',
  inviteCode: null,
  me: 'a',
  members: [
    { id: 'a', displayName: 'Alex', birthday: '1998-12-03' },
    { id: 'b', displayName: 'Sam', birthday: '1999-06-30' },
  ],
}

function countdown(id: string, title: string, date: string): Item<CountdownData> {
  return { id, kind: 'countdown', owner: 'a', visibility: 'shared', data: { title, date }, createdAt: '', updatedAt: '' }
}

describe('upcomingDates', () => {
  it('lists anniversary, birthdays and countdowns, soonest first, without past dates', () => {
    const list = upcomingDates(
      space,
      [countdown('c1', 'Trip to Penang', '2026-12-20'), countdown('c2', 'Concert', '2026-10-01')],
      '2026-11-28',
    )
    expect(list.map((u) => [u.title, u.date, u.daysLeft])).toEqual([
      ['My birthday', '2026-12-03', 5],
      ['Trip to Penang', '2026-12-20', 22],
      ['Our 4th anniversary', '2027-02-14', 78],
      ["Sam's birthday", '2027-06-30', 214],
    ])
    expect(list[1].itemId).toBe('c1')
    expect(list[0].itemId).toBeUndefined()
  })

  it('shows the first anniversary ahead, and none on day one', () => {
    const list = upcomingDates({ ...space, startDate: '2026-06-01', members: [] }, [], '2026-11-28')
    expect(list.map((u) => u.title)).toEqual(['Our 1st anniversary'])
    expect(upcomingDates({ ...space, startDate: '2026-11-28', members: [] }, [], '2026-11-28')).toEqual([])
  })
})

import { petAge } from '../features/pets/pets'

describe('pets', () => {
  it('adds pet birthdays and upcoming vet visits to Coming up, but not past visits', () => {
    const pets = [
      { name: 'Mochi', birthday: '2024-12-10', nextVet: '2026-12-01' },
      { name: 'Kopi', birthday: null, nextVet: '2026-11-01' },
    ]
    const list = upcomingDates({ ...space, startDate: null, members: [] }, [], '2026-11-28', pets)
    expect(list.map((u) => [u.title, u.date])).toEqual([
      ['🏥 Vet visit: Mochi', '2026-12-01'],
      ["🐾 Mochi's birthday", '2026-12-10'],
    ])
  })

  it('works out a pet age in years and months', () => {
    expect(petAge('2024-12-10', '2026-11-28')).toEqual({ years: 1, months: 11 })
    expect(petAge('2024-11-28', '2026-11-28')).toEqual({ years: 2, months: 0 })
    expect(petAge('2026-10-30', '2026-11-28')).toEqual({ years: 0, months: 0 })
  })
})

import { onThisDay, yearsAgo } from '../features/memories/MemoriesScreen'
import { petIdNumber } from '../features/pets/PetIdCard'

describe('memories and pet ID', () => {
  const memory = (id: string, date: string) => ({
    id, kind: 'memory', owner: 'a', visibility: 'shared' as const, createdAt: '', updatedAt: '',
    data: { title: id, date, place: '', note: '', photoIds: [] },
  })

  it('finds memories from earlier years on the same day', () => {
    const list = [memory('first date', '2023-11-29'), memory('today', '2026-11-29'), memory('other', '2024-11-28')]
    expect(onThisDay(list, '2026-11-29').map((m) => m.id)).toEqual(['first date'])
    expect(yearsAgo('2023-11-29', '2026-11-29')).toBe(3)
  })

  it('makes a stable pet ID number', () => {
    expect(petIdNumber('3f2a91c0-1234-4abc-8def-000000000000')).toBe('TG-3F2A-91C0')
  })
})

import { isDone, pace, percent } from '../features/plan/goalLogic'

describe('goals', () => {
  it('works out progress and the weekly pace to hit a deadline', () => {
    const g = { title: 'Trip', kind: 'money' as const, target: 3000, current: 1200, unit: '', deadline: '2027-01-24' }
    expect(percent(g)).toBe(40)
    expect(isDone(g)).toBe(false)
    // 1800 left over 8 weeks (56 days) = 225 a week
    expect(pace(g, '2026-11-29')).toEqual({ daysLeft: 56, perWeek: 225 })
    expect(pace({ ...g, current: 3000 }, '2026-11-29')).toBeNull()
    expect(pace({ ...g, deadline: null }, '2026-11-29')).toBeNull()
    expect(pace(g, '2027-02-01')?.daysLeft).toBeLessThan(0)
  })
})

import { stepCorners, todaysMoodLines } from '../features/us/moodTimelineLogic'

describe("today's mood timeline", () => {
  const at = (h: number, m: number, owner: string, level: 1 | 2 | 3 | 4 | 5, day = 29) => ({
    id: `${owner}${h}${m}`, kind: 'mood', owner, visibility: 'shared' as const, updatedAt: '',
    createdAt: new Date(2026, 10, day, h, m).toISOString(), data: { level },
  })

  it("keeps only today's check-ins per person, in time order, from 6 am at the latest", () => {
    const moods = [at(14, 30, 'a', 4), at(8, 15, 'a', 2), at(9, 0, 'b', 3), at(22, 0, 'a', 5, 28)]
    const { lines, from, to, now } = todaysMoodLines(moods, ['a', 'b'], new Date(2026, 10, 29, 16, 0))
    expect(lines.map((l) => l.points.map((p) => [p.minute, p.level]))).toEqual([[[495, 2], [870, 4]], [[540, 3]]])
    expect([from, to, now]).toEqual([360, 1020, 960])
    const early = todaysMoodLines([at(5, 40, 'a', 3)], ['a'], new Date(2026, 10, 29, 7, 0))
    expect([early.from, early.to]).toEqual([300, 660]) // at least 6 hours shown
  })

  it('holds each mood until the next check-in, then until now', () => {
    const { lines } = todaysMoodLines([at(8, 0, 'a', 2), at(12, 0, 'a', 4)], ['a'], new Date(2026, 10, 29, 15, 0))
    expect(stepCorners(lines[0].points, 900)).toEqual([[480, 2], [720, 2], [720, 4], [900, 4]])
    expect(stepCorners([], 900)).toEqual([])
  })
})
