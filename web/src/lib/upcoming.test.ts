import { describe, expect, it } from 'vitest'
import type { CountdownData, Item, Space } from './types'
import { upcomingDates } from './upcoming'

const space: Space = {
  name: 'Us',
  startDate: '2023-02-14',
  inviteCode: null, inviteExpiresAt: null,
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

import { jarState } from '../features/habits/habitLogic'

describe('habit jar', () => {
  const habit = { title: 'Procrastinating', emoji: '⏰', who: 'a', limit: 3, punishment: 'Dishes', reward: 'Movie', rewardDays: 7,
    resetAt: '2026-11-01T00:00:00.000Z', rewardFrom: '2026-11-01T00:00:00.000Z' }
  const slip = (id: string, at: string, habitId = 'h1') => ({ id, kind: 'habit_slip', owner: 'b', visibility: 'shared' as const, createdAt: at, updatedAt: at, data: { habitId, habitTitle: '', note: '' } })

  it('counts coins since the jar was emptied and flags the punishment at the limit', () => {
    const slips = [slip('1', '2026-10-30T10:00:00.000Z'), slip('2', '2026-11-10T10:00:00.000Z'), slip('3', '2026-11-12T10:00:00.000Z'), slip('x', '2026-11-13T10:00:00.000Z', 'other')]
    const s = jarState(habit, 'h1', slips, new Date('2026-11-14T10:00:00.000Z'))
    expect([s.coins, s.over, s.cleanDays, s.rewardReady]).toEqual([2, false, 2, false])
    const full = jarState(habit, 'h1', [...slips, slip('4', '2026-11-13T09:00:00.000Z')], new Date('2026-11-14T10:00:00.000Z'))
    expect([full.coins, full.over]).toEqual([3, true])
    // Punishment done: the jar empties.
    expect(jarState({ ...habit, resetAt: '2026-11-14T00:00:00.000Z' }, 'h1', slips, new Date('2026-11-14T10:00:00.000Z')).coins).toBe(0)
  })

  it('earns the reward after enough clean days, counting from the last slip or last reward', () => {
    const s = jarState(habit, 'h1', [slip('1', '2026-11-02T10:00:00.000Z')], new Date('2026-11-09T11:00:00.000Z'))
    expect([s.cleanDays, s.rewardReady, s.rewardProgress]).toEqual([7, true, 1])
    const claimed = jarState({ ...habit, rewardFrom: '2026-11-09T11:00:00.000Z' }, 'h1', [slip('1', '2026-11-02T10:00:00.000Z')], new Date('2026-11-12T11:00:00.000Z'))
    expect([claimed.cleanDays, claimed.rewardReady]).toEqual([3, false])
  })
})

import { formatDuration, goalOf, poopSeconds, poopsOn, runningPoop, waterOn, week } from '../features/body/bodyLogic'

describe('water and poop targets', () => {
  const at = (h: number, d = 29) => new Date(2026, 10, d, h, 0, 0).toISOString()
  const item = <T,>(id: string, owner: string, createdAt: string, data: T) => ({ id, kind: 'x', owner, visibility: 'shared' as const, createdAt, updatedAt: createdAt, data })

  it('adds up today’s water per person and uses default goals', () => {
    const water = [item('1', 'a', at(9), { ml: 250 }), item('2', 'a', at(13), { ml: 500 }), item('3', 'b', at(10), { ml: 250 }), item('4', 'a', at(10, 28), { ml: 250 })]
    expect(waterOn(water, 'a', '2026-11-29')).toBe(750)
    expect(goalOf([], 'a').waterMl).toBe(2000)
    expect(goalOf([item('g', 'a', at(1), { waterMl: 3000 })] as never, 'a')).toEqual({ waterMl: 3000, glassMl: 250, poops: 1 })
    expect(week(water, [], 'a', new Date(2026, 10, 29, 20)).map((d) => d.water)).toEqual([0, 0, 0, 0, 0, 250, 750])
  })

  it('times visits, counts finished ones, and ignores forgotten timers', () => {
    const done = item('p1', 'a', at(8), { startAt: at(8), endAt: new Date(2026, 10, 29, 8, 4, 30).toISOString() })
    const running = item('p2', 'a', at(12), { startAt: at(12), endAt: null })
    expect(poopSeconds(done.data)).toBe(270)
    expect(formatDuration(270)).toBe('4:30')
    expect(poopsOn([done, running], 'a', '2026-11-29').length).toBe(1)
    expect(runningPoop([done, running], 'a', new Date(2026, 10, 29, 12, 5))?.id).toBe('p2')
    expect(runningPoop([done, running], 'a', new Date(2026, 10, 29, 15))).toBeNull()
  })
})

import { recapWeek, weekRecap } from '../features/us/recapLogic'

describe('weekly recap', () => {
  it('shows this week on Sunday, last week on Monday, nothing other days', () => {
    expect(recapWeek(new Date(2026, 10, 29, 10))).toEqual({ start: '2026-11-23', end: '2026-11-29', thisWeek: true })
    expect(recapWeek(new Date(2026, 10, 30, 10))).toEqual({ start: '2026-11-23', end: '2026-11-29', thisWeek: false })
    expect(recapWeek(new Date(2026, 10, 27, 10))).toBeNull()
  })

  it('counts each of us for the week only', () => {
    const at = (d: number, h = 12) => new Date(2026, 10, d, h).toISOString()
    const item = <T,>(id: string, owner: string, createdAt: string, data: T) => ({ id, kind: 'x', owner, visibility: 'shared' as const, createdAt, updatedAt: createdAt, data })
    const r = weekRecap(
      {
        members: ['a', 'b'],
        chat: [item('1', 'a', at(24), { text: 'hi' }), item('2', 'b', at(25), { text: 'yo' }), item('3', 'a', at(20), { text: 'old' }), item('4', 'a', at(25), { text: 'bot', bot: true })],
        water: [item('w1', 'a', at(24, 9), { ml: 1500 }), item('w2', 'a', at(24, 15), { ml: 500 }), item('w3', 'a', at(25), { ml: 250 })],
        goals: [],
        poops: [item('p1', 'b', at(26), { startAt: at(26), endAt: at(26, 13) }), item('p2', 'b', at(26), { startAt: at(26), endAt: null })],
        habits: [item('h', 'b', at(1), { title: 'x', emoji: '', who: 'a', limit: 3, punishment: '', reward: '', rewardDays: 7, resetAt: at(1), rewardFrom: at(1) })],
        slips: [item('s1', 'b', at(27), { habitId: 'h', habitTitle: 'x', note: '' })],
        expenses: [
          item('e1', 'a', at(24), { amount: 1000, note: '', category: 'Food', paidBy: 'a', split: 'equal' as const, date: '2026-11-24' }),
          item('e2', 'a', at(24), { amount: 500, note: '', category: 'Food', paidBy: 'a', split: 'personal' as const, date: '2026-11-24' }),
          item('e3', 'a', at(24), { amount: 700, note: '', category: 'Settle up', paidBy: 'a', split: 'other' as const, date: '2026-11-24' }),
        ],
        moods: [item('m1', 'a', at(24), { level: 4 as const }), item('m2', 'a', at(25), { level: 2 as const })],
      },
      '2026-11-23',
      '2026-11-29',
    )
    expect(r.people.a).toEqual({ messages: 1, waterDays: 1, poops: 0, coins: 1, mood: 3 })
    expect(r.people.b).toEqual({ messages: 1, waterDays: 0, poops: 1, coins: 0, mood: null })
    expect([r.messages, r.spent]).toEqual([2, 1000])
  })
})

import { activeMoments, hasUnseen, startIndex } from '../features/moments/momentsLogic'

describe('moments', () => {
  const now = new Date('2026-11-29T12:00:00.000Z').getTime()
  const m = (id: string, owner: string, hoursAgo: number) => {
    const at = new Date(now - hoursAgo * 3_600_000).toISOString()
    return { id, kind: 'moment', owner, visibility: 'shared' as const, createdAt: at, updatedAt: at, data: { photoId: null, text: id, bg: 'rose', caption: '' } }
  }
  const all = [m('old', 'a', 30), m('m2', 'a', 2), m('m1', 'a', 5), m('b1', 'b', 1)]

  it('keeps the last 24 hours, oldest first, per person', () => {
    expect(activeMoments(all, 'a', now).map((x) => x.id)).toEqual(['m1', 'm2'])
    expect(activeMoments(all, 'b', now).map((x) => x.id)).toEqual(['b1'])
  })

  it('starts at the first unseen moment', () => {
    const list = activeMoments(all, 'a', now)
    expect(hasUnseen(list, '')).toBe(true)
    expect(startIndex(list, list[0].createdAt)).toBe(1)
    expect(hasUnseen(list, list[1].createdAt)).toBe(false)
    expect(startIndex(list, list[1].createdAt)).toBe(0)
  })
})

import { bothReady, toneHint } from '../features/makeup/makeupLogic'

describe('kiss and make up', () => {
  it('gently flags shouting and blaming, not calm messages', () => {
    expect(toneHint('WHY DID YOU DO THAT')).toBe('caps')
    expect(toneHint('You always forget')).toBe('blame')
    expect(toneHint('你总是这样')).toBe('blame')
    expect(toneHint('I feel hurt when plans change last minute')).toBeNull()
    expect(toneHint('OK')).toBeNull()
  })

  it('makes up only when both are ready', () => {
    const talk = { topic: '', feelings: {}, needs: {}, status: 'open' as const, ready: ['a'], pauseUntil: null, agreement: '', resolvedAt: null }
    expect(bothReady(talk, ['a', 'b'])).toBe(false)
    expect(bothReady({ ...talk, ready: ['a', 'b'] }, ['a', 'b'])).toBe(true)
  })
})

import { affirmationFor, AFFIRMATIONS, loveState } from '../features/us/loveLogic'

describe('daily love check-in', () => {
  const tap = (owner: string, day: string) => ({ id: owner + day, kind: 'love_tap', owner, visibility: 'shared' as const, createdAt: `${day}T10:00:00.000Z`, updatedAt: '', data: { day } })

  it('counts days with love, never resets when a day is missed', () => {
    const taps = [tap('a', '2026-11-01'), tap('b', '2026-11-01'), tap('a', '2026-11-05'), tap('b', '2026-11-29')]
    expect(loveState(taps, 'a', 'b', '2026-11-29')).toEqual({ loveDays: 3, meToday: false, partnerToday: true, mine: 2 })
    expect(loveState([...taps, tap('a', '2026-11-29')], 'a', 'b', '2026-11-29').loveDays).toBe(3)
  })

  it('keeps the same kind word all day', () => {
    expect(affirmationFor('2026-11-29', AFFIRMATIONS)).toBe(affirmationFor('2026-11-29', AFFIRMATIONS))
    expect(AFFIRMATIONS).toContain(affirmationFor('2026-11-30', AFFIRMATIONS))
  })
})

import { savingsHistory, savingsStreak } from './money'

describe('monthly savings goal', () => {
  const inc = (month: string, amount: number) => ({ id: 'i' + month, kind: 'income', owner: 'a', visibility: 'shared' as const, createdAt: '', updatedAt: '', data: { amount, note: '', category: 'Salary', date: `${month}-05` } })
  const exp = (month: string, amount: number, category = 'Food') => ({ id: 'e' + month + amount, kind: 'expense', owner: 'a', visibility: 'shared' as const, createdAt: '', updatedAt: '', data: { amount, note: '', category, paidBy: 'a', split: 'equal' as const, date: `${month}-10` } })

  it('marks each month hit or missed, the current one in progress, empty months as empty', () => {
    const incomes = [inc('2026-09', 500000), inc('2026-10', 500000), inc('2026-11', 500000)]
    const expenses = [exp('2026-09', 300000), exp('2026-10', 450000), exp('2026-11', 100000), exp('2026-10', 99999, 'Settle up')]
    const h = savingsHistory(expenses, incomes, 100000, '2026-11', 4)
    expect(h.map((m) => [m.month, m.saved, m.status])).toEqual([
      ['2026-08', 0, 'empty'],
      ['2026-09', 200000, 'hit'],
      ['2026-10', 50000, 'missed'],
      ['2026-11', 400000, 'hit'],
    ])
    expect(savingsStreak(h)).toBe(1)
  })

  it('counts a streak back from last month while this month is still going', () => {
    const incomes = [inc('2026-09', 500000), inc('2026-10', 500000)]
    const h = savingsHistory([], incomes, 100000, '2026-11', 3)
    expect(h.map((m) => m.status)).toEqual(['hit', 'hit', 'progress'])
    expect(savingsStreak(h)).toBe(2)
  })
})

import { nextBillDate } from './money'

describe('monthly bills', () => {
  it('finds the next date, using the last day in short months', () => {
    expect(nextBillDate(5, '', '2026-11-29')).toBe('2026-12-05')
    expect(nextBillDate(30, '', '2026-11-29')).toBe('2026-11-30')
    expect(nextBillDate(31, '', '2027-02-10')).toBe('2027-02-28')
    expect(nextBillDate(1, '2027-01', '2026-11-29')).toBe('2027-01-01')
  })
})

import { choreStatus, lastWeekWinner, weekPoints, weekStart } from '../features/chores/choresLogic'

describe('chores with points', () => {
  const done = (owner: string, day: string, points: number, choreId = 'c') => ({ id: owner + day + points, kind: 'chore_done', owner, visibility: 'shared' as const, createdAt: new Date(`${day}T12:00:00`).toISOString(), updatedAt: '', data: { choreId, title: '', points } })
  const chore = (every: 'daily' | 'weekly' | 'anytime') => ({ id: 'c', kind: 'chore', owner: 'a', visibility: 'shared' as const, createdAt: '', updatedAt: '', data: { title: 'Dishes', emoji: '🍽️', points: 2, every } })

  it('weeks start on Monday', () => {
    expect(weekStart('2026-11-29')).toBe('2026-11-23') // Sunday
    expect(weekStart('2026-11-30')).toBe('2026-11-30') // Monday
  })

  it('adds up points per week and finds last week’s winner', () => {
    const dones = [done('a', '2026-11-23', 2), done('b', '2026-11-24', 3), done('b', '2026-11-29', 1), done('a', '2026-11-30', 5)]
    expect(weekPoints(dones, ['a', 'b'], '2026-11-23')).toEqual({ a: 2, b: 4 })
    expect(lastWeekWinner(dones, ['a', 'b'], '2026-12-01').winner).toBe('b')
    expect(lastWeekWinner([done('a', '2026-11-23', 2), done('b', '2026-11-24', 2)], ['a', 'b'], '2026-12-01').winner).toBeNull()
  })

  it('knows when a chore is due again', () => {
    expect(choreStatus(chore('daily'), [done('a', '2026-11-28', 2)], '2026-11-29').due).toBe(true)
    expect(choreStatus(chore('daily'), [done('a', '2026-11-29', 2)], '2026-11-29').due).toBe(false)
    expect(choreStatus(chore('weekly'), [done('a', '2026-11-24', 2)], '2026-11-29').due).toBe(false)
    expect(choreStatus(chore('weekly'), [done('a', '2026-11-20', 2)], '2026-11-29').due).toBe(true)
    expect(choreStatus(chore('anytime'), [], '2026-11-29').due).toBe(false)
  })
})

import { asleepNow, bedMinutes, lastNights, summary } from '../features/sleep/sleepLogic'

describe('sleep tracker', () => {
  const at = (day: number, h: number, m = 0) => new Date(2026, 10, day, h, m).toISOString()
  const s = (id: string, owner: string, start: string, end: string | null) => ({ id, kind: 'sleep', owner, visibility: 'shared' as const, createdAt: start, updatedAt: '', data: { start, end } })

  it('knows who is asleep, ignoring forgotten "good mornings"', () => {
    const list = [s('1', 'a', at(29, 0, 30), null), s('2', 'b', at(27, 23), null)]
    expect(asleepNow(list, 'a', new Date(2026, 10, 29, 6).getTime())?.id).toBe('1')
    expect(asleepNow(list, 'b', new Date(2026, 10, 29, 6).getTime())).toBeNull()
  })

  it('adds up each night by the morning you woke, with averages and late nights', () => {
    const list = [s('1', 'a', at(27, 23), at(28, 7)), s('2', 'a', at(29, 1, 30), at(29, 8, 30)), s('3', 'b', at(28, 22), at(29, 6))]
    const n = lastNights(list, 'a', '2026-11-29', 3)
    expect(n.map((x) => [x.day, x.hours])).toEqual([['2026-11-27', 0], ['2026-11-28', 8], ['2026-11-29', 7]])
    const sum = summary(n)
    expect([sum.avg, sum.late, sum.tracked]).toEqual([7.5, 1, 2])
    expect(bedMinutes(at(27, 23))).toBe(300)
    expect(bedMinutes(at(29, 1, 30))).toBe(450)
  })
})

import { dueLabel, sortTodos } from '../features/plan/todoLogic'

describe('to-dos with a date and time', () => {
  const todo = (id: string, data: Partial<{ dueDate: string | null; dueTime: string | null; done: boolean }>, createdAt = '2026-11-01') => ({ id, kind: 'todo', owner: 'a', visibility: 'shared' as const, createdAt, updatedAt: '', data: { text: id, done: false, assignee: 'both', ...data } })

  it('labels the due day, and overdue ones', () => {
    expect(dueLabel(todo('x', {}).data, '2026-11-29')).toBeNull()
    expect(dueLabel(todo('x', { dueDate: '2026-11-30' }).data, '2026-11-29')).toMatchObject({ text: 'Tomorrow', overdue: false, soon: true })
    expect(dueLabel(todo('x', { dueDate: '2026-11-27' }).data, '2026-11-29')).toMatchObject({ overdue: true })
    expect(dueLabel(todo('x', { dueDate: '2026-11-27', done: true }).data, '2026-11-29')).toMatchObject({ overdue: false })
  })

  it('puts the soonest due first, undated next, done last', () => {
    const list = [todo('done', { dueDate: '2026-11-01', done: true }), todo('nodate', {}), todo('later', { dueDate: '2026-12-05' }), todo('soon', { dueDate: '2026-11-30', dueTime: '09:00' }), todo('soon-earlier', { dueDate: '2026-11-30', dueTime: '08:00' })]
    expect(sortTodos(list).map((x) => x.id)).toEqual(['soon-earlier', 'soon', 'later', 'nodate', 'done'])
  })
})

import { isMilestoneDay, milestonesToday, nextMilestone } from '../features/us/milestoneLogic'

describe('milestones', () => {
  it('celebrates every 100 days, 520 and 1314', () => {
    expect([100, 520, 1000, 1314, 99, 521].map(isMilestoneDay)).toEqual([true, true, true, true, false, false])
  })

  it('finds today’s milestones: day counts, anniversary and birthdays', () => {
    const m = milestonesToday('2027-02-14', '2024-02-14', [{ name: 'Sam', date: '1999-02-14', me: false }, { name: 'Alex', date: '1998-12-20', me: true }])
    expect(m.map((x) => x.key)).toEqual(['anniversary-3', 'birthday-Sam-2027'])
    expect(milestonesToday('2026-11-10', '2024-02-14', []).map((x) => x.key)).toEqual(['days-1000'])
  })

  it('knows the next one coming', () => {
    expect(nextMilestone('2026-11-29', '2024-02-14')).toEqual({ days: 1100, inDays: 81 })
  })
})

import { tripDays, tripPhase } from '../features/trips/tripLogic'

describe('trips', () => {
  const trip = { name: 'Bali', emoji: '🏝️', destination: 'Bali', start: '2026-12-20', end: '2026-12-23', budget: 0 }
  it('counts down, then shows which day we are on', () => {
    expect(tripPhase(trip, '2026-11-29')).toMatchObject({ phase: 'upcoming', inDays: 21, days: 4 })
    expect(tripPhase(trip, '2026-12-21')).toMatchObject({ phase: 'now', dayOf: 2 })
    expect(tripPhase(trip, '2026-12-24').phase).toBe('past')
  })
  it('lists every day', () => {
    expect(tripDays(trip)).toEqual(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'])
  })
})

import { favourites, slotForTime, weekSummary, type MealLogData } from '../features/meals/mealLogic'

describe('meal diary', () => {
  const m = (id: string, date: string, slot: MealLogData['slot'], text: string, who = 'both') => ({
    id, kind: 'meal_log', owner: 'a', visibility: 'shared' as const, createdAt: `${date}T08:00:00Z`, updatedAt: '',
    data: { date, slot, text, who, place: '', photoId: null, rating: 0 as const },
  })

  it('guesses the meal from the time of day', () => {
    const at = (h: number, min = 0) => slotForTime(new Date(2026, 10, 29, h, min))
    expect([at(2), at(8), at(11, 29), at(12), at(16), at(19), at(23)]).toEqual(['supper', 'breakfast', 'breakfast', 'lunch', 'lunch', 'dinner', 'supper'])
  })

  it('counts this week’s meals, the ones together, and days logged (snacks aside)', () => {
    const list = [m('1', '2026-11-23', 'lunch', 'Laksa'), m('2', '2026-11-23', 'dinner', 'Rice', 'a'), m('3', '2026-11-24', 'snack', 'Boba'), m('4', '2026-11-20', 'lunch', 'Old')]
    const week = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']
    expect(weekSummary(list, week)).toEqual({ meals: 2, together: 1, days: 1 })
  })

  it('finds our go-to food, ignoring case, only things eaten more than once', () => {
    const list = [m('1', '2026-11-23', 'lunch', 'Laksa'), m('2', '2026-11-24', 'lunch', 'laksa '), m('3', '2026-11-25', 'lunch', 'Pho')]
    expect(favourites(list)).toEqual([{ text: 'Laksa', count: 2 }])
  })
})

import { lastDayOf, monthRecap, previousMonth, shiftMonth } from '../features/recap/monthLogic'

describe('monthly recap', () => {
  const it_ = <T,>(id: string, kind: string, owner: string, createdAt: string, data: T) => ({ id, kind, owner, visibility: 'shared' as const, createdAt, updatedAt: createdAt, data })
  const none = { chat: [], moments: [], memories: [], meals: [], wheelMeals: [], expenses: [], todos: [], bucket: [], trips: [], choreDones: [], water: [], poops: [], sleeps: [], moods: [], loveTaps: [] }

  it('knows which month to look back at', () => {
    expect(previousMonth('2026-12-01')).toBe('2026-11')
    expect(previousMonth('2027-01-03')).toBe('2026-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(lastDayOf('2028-02')).toBe('2028-02-29')
  })

  it('adds up a month: talk, food, money, memories and each of us', () => {
    const r = monthRecap(
      {
        ...none,
        members: ['a', 'b'],
        startDate: '2026-11-01',
        chat: [
          it_('1', 'chat', 'a', '2026-11-03T10:00:00', { text: 'Miss you 🥰🥰' }),
          it_('2', 'chat', 'b', '2026-11-04T10:00:00', { text: 'me too 🥰', photoId: 'p1' }),
          it_('3', 'chat', 'b', '2026-10-30T10:00:00', { text: 'old' }),
          it_('4', 'chat', 'b', '2026-11-05T10:00:00', { text: 'hi', unsent: true }),
        ],
        meals: [
          it_('m1', 'meal_log', 'a', '2026-11-02T12:00:00', { date: '2026-11-02', slot: 'lunch' as const, text: 'Laksa', who: 'both', place: 'Kopitiam', photoId: null, rating: 3 as const }),
          it_('m2', 'meal_log', 'a', '2026-11-09T12:00:00', { date: '2026-11-09', slot: 'lunch' as const, text: 'laksa', who: 'a', place: 'Kopitiam', photoId: 'p2', rating: 0 as const }),
        ],
        expenses: [
          it_('e1', 'expense', 'a', '2026-11-02T12:00:00', { amount: 3000, note: '', category: 'Food', paidBy: 'a', split: 'equal' as const, date: '2026-11-02' }),
          it_('e2', 'expense', 'a', '2026-11-02T12:00:00', { amount: 9000, note: '', category: 'Shopping', paidBy: 'a', split: 'personal' as const, date: '2026-11-02' }),
        ],
        memories: [it_('mem', 'memory', 'a', '2026-11-20T12:00:00', { title: 'Beach day', date: '2026-11-15', place: '', note: '', photoIds: ['p0'] })],
        water: [it_('w', 'water', 'b', '2026-11-04T10:00:00', { ml: 1500 })],
      },
      '2026-11',
      '2026-12-02',
    )
    expect(r.daysTogether).toBe(29) // same count as on Us
    expect(monthRecap({ ...none, members: ['a'], startDate: '2026-11-01' }, '2026-11', '2026-11-10').daysTogether).toBe(9)
    expect(r.messages).toBe(2)
    expect(r.people.b.messages).toBe(1)
    expect(r.topEmojis).toEqual(['🥰'])
    expect(r.meals).toMatchObject({ logged: 2, together: 1, topDishes: [{ text: 'Laksa', count: 2 }], topPlaces: [{ text: 'Kopitiam', count: 2 }], loved: ['Laksa'] })
    expect(r.spent).toBe(3000)
    expect(r.topCategory).toEqual({ category: 'Food', amount: 3000 })
    expect(r.memories.map((m) => m.title)).toEqual(['Beach day'])
    expect(r.photos).toEqual(['p0', 'p2', 'p1'])
    expect(r.people.b.waterLitres).toBe(1.5)
    expect(r.empty).toBe(false)
  })

  it('is empty for a month with nothing in it', () => {
    expect(monthRecap({ ...none, members: ['a'], startDate: null }, '2020-01').empty).toBe(true)
  })
})

import { currentStatus } from '../features/status/statusLogic'

describe('my status', () => {
  const s = (id: string, owner: string, createdAt: string, text: string, until: string | null) => ({ id, kind: 'status', owner, visibility: 'shared' as const, createdAt, updatedAt: createdAt, data: { emoji: '💼', text, textZh: text, until } })
  const at = (iso: string) => new Date(iso).getTime()

  it('shows the newest status until it ends, is cleared, or goes stale', () => {
    const list = [s('1', 'a', '2026-11-29T09:00:00Z', 'In a meeting', '2026-11-29T10:00:00Z'), s('2', 'b', '2026-11-29T08:00:00Z', 'Working', null)]
    expect(currentStatus(list, 'a', at('2026-11-29T09:30:00Z'))?.id).toBe('1')
    expect(currentStatus(list, 'a', at('2026-11-29T10:01:00Z'))).toBeNull()
    expect(currentStatus(list, 'b', at('2026-11-29T19:00:00Z'))?.id).toBe('2')
    expect(currentStatus(list, 'b', at('2026-11-29T21:00:00Z'))).toBeNull()
    expect(currentStatus([...list, s('3', 'a', '2026-11-29T09:10:00Z', '', null)], 'a', at('2026-11-29T09:30:00Z'))).toBeNull()
  })
})

import { timeline } from '../features/timeline/timelineLogic'
import { todayISO as dayOf } from './dates'

describe('today timeline', () => {
  const it_ = <T,>(id: string, owner: string, createdAt: string, data: T, updatedAt = createdAt) => ({ id, kind: 'x', owner, visibility: 'shared' as const, createdAt, updatedAt, data })
  const none = { meals: [], poops: [], water: [], sleeps: [], moods: [], statuses: [], moments: [], todos: [], choreDones: [], expenses: [], memories: [], checkins: [], loveTaps: [], waterGoal: () => 500, money: (c: number) => `RM ${(c / 100).toFixed(2)}` }
  const day = dayOf(new Date())
  const at = (h: number, m = 0) => new Date(new Date(`${day}T00:00:00`).getTime() + (h * 60 + m) * 60_000).toISOString()

  it('lists what each of us did today, in order, with shared meals for both', () => {
    const events = timeline(
      {
        ...none,
        meals: [it_('m', 'a', at(12, 30), { date: day, slot: 'lunch' as const, text: 'Laksa', who: 'both', place: '', photoId: null, rating: 0 as const })],
        poops: [it_('p', 'b', at(9), { startAt: at(9), endAt: at(9, 6) })],
        water: [it_('w1', 'b', at(10), { ml: 250 }), it_('w2', 'b', at(11), { ml: 250 })],
        sleeps: [it_('s', 'b', at(0, 30), { start: at(0, 30), end: at(7, 45) })],
      },
      ['a', 'b'],
      day,
    )
    expect(events.map((e) => `${e.who} ${e.text}`)).toEqual([
      'b Went to sleep',
      'b Woke up (slept 7 h 15 min)',
      'b Pooped (6 min)',
      'b Drank 250 ml (0.3 L today)',
      'b Water goal reached! 0.5 L',
      'a Lunch: Laksa · 💕',
      'b Lunch: Laksa · 💕',
    ])
    expect(timeline({ ...none, poops: [it_('p', 'b', at(9), { startAt: at(9), endAt: null })] }, ['a'], day)).toEqual([])
  })
})

import { alignToRepeat, nextDue, tickRepeating } from '../features/plan/todoLogic'

describe('repeating to-dos', () => {
  // 2026-11-27 is a Friday.
  it('finds the next day for each kind of repeat', () => {
    expect(nextDue('2026-11-27', 'daily', '2026-11-27')).toBe('2026-11-28')
    expect(nextDue('2026-11-27', 'weekdays', '2026-11-27')).toBe('2026-11-30')
    expect(nextDue('2026-11-27', 'weekends', '2026-11-27')).toBe('2026-11-28')
    expect(nextDue('2026-11-27', 'weekly', '2026-11-27')).toBe('2026-12-04')
    expect(nextDue('2026-01-31', 'monthly', '2026-01-31')).toBe('2026-02-28')
    expect(alignToRepeat('2026-11-28', 'weekdays')).toBe('2026-11-30')
  })

  it('moves on after ticking, never back into the past', () => {
    const late = tickRepeating({ text: 'Gym', done: false, assignee: 'both', dueDate: '2026-11-20', repeat: 'weekly' }, '2026-11-29')
    expect(late).toMatchObject({ done: false, dueDate: '2026-12-04' })
    expect(late.lastDoneAt).toBeTruthy()
    const early = tickRepeating({ text: 'Bins', done: false, assignee: 'both', dueDate: '2026-11-30', repeat: 'weekdays' }, '2026-11-29')
    expect(early.dueDate).toBe('2026-12-01')
  })
})

import { canDoOn, daysLabel } from '../features/bucket/bucketDays'
import { resolveLayout, US_SECTIONS } from '../features/us/usLayout'
const US_SECTIONS_COUNT = US_SECTIONS.length

describe('bucket list days and Us layout', () => {
  it('knows which days fit', () => {
    const sunday = new Date(2026, 10, 29)
    expect(canDoOn([0], sunday)).toBe(true)
    expect(canDoOn([1, 2, 3, 4, 5], sunday)).toBe(false)
    expect(canDoOn([], sunday)).toBe(true)
    expect(daysLabel([0])).toBe('Sundays only')
    expect(daysLabel([6, 0])).toBe('Weekends')
    expect(daysLabel([1, 3])).toBe('Mon, Wed')
    expect(daysLabel([])).toBeNull()
  })

  it('keeps my order and slots new cards in where they belong', () => {
    const l = resolveLayout({ order: ['timeline', 'status'], hidden: ['recap', 'nope'] })
    expect(l.order.indexOf('timeline')).toBeLessThan(l.order.indexOf('status'))
    // "Going on now & do now" is new and belongs at the very top.
    expect(l.order[0]).toBe('now')
    expect(l.order[1]).toBe('timeline')
    expect(l.order).toContain('upcoming')
    expect(l.order.length).toBe(US_SECTIONS_COUNT)
    expect(l.hidden).toEqual(['recap'])
  })
})

import { bestStreak, streak } from '../features/badges/badgeLogic'
import { deck, matches } from '../features/match/matchLogic'
import { questionFor, QUESTIONS } from '../features/question/questionLogic'

describe('streaks, matches and daily questions', () => {
  it('counts days in a row, not broken until today is over', () => {
    const days = new Set(['2026-11-26', '2026-11-27', '2026-11-28'])
    expect(streak(days, '2026-11-29')).toBe(3) // nothing today yet, still alive
    expect(streak(days, '2026-11-30')).toBe(0)
    expect(streak(new Set([...days, '2026-11-29']), '2026-11-29')).toBe(4)
    expect(bestStreak(new Set(['2026-11-01', '2026-11-02', '2026-11-10']))).toBe(2)
  })

  it('finds matches only when we both liked it, and hides what I swiped', () => {
    const s = (id: string, owner: string, key: string, like: boolean, at = '2026-11-29T10:00:00Z') => ({ id, kind: 'swipe', owner, visibility: 'shared' as const, createdAt: at, updatedAt: at, data: { key, title: key, emoji: '💕', like } })
    const all = [s('1', 'a', 'idea:Bowling', true), s('2', 'b', 'idea:Bowling', true), s('3', 'a', 'idea:Spa day', true), s('4', 'b', 'idea:Spa day', false)]
    expect(matches(all, 'a', 'b').map((m) => m.data.key)).toEqual(['idea:Bowling'])
    expect(deck([{ key: 'idea:Bowling', title: 'Bowling', emoji: '🎳', from: 'idea' }, { key: 'idea:Hiking', title: 'Hiking', emoji: '🥾', from: 'idea' }], all, 'a').map((c) => c.key)).toEqual(['idea:Hiking'])
  })

  it('asks the same question to both of us, a new one each day', () => {
    expect(questionFor('2026-01-01')).toBe(QUESTIONS[0])
    expect(questionFor('2026-01-02')).toBe(QUESTIONS[1])
    expect(questionFor('2025-12-31')).toBe(QUESTIONS[QUESTIONS.length - 1])
  })
})

import { inboxItems, unreadCount } from '../features/inbox/inboxLogic'

describe('notification list', () => {
  const it_ = (id: string, owner: string, createdAt: string, data: Record<string, unknown> = {}) => ({ id, kind: 'x', owner, visibility: 'shared' as const, createdAt, updatedAt: createdAt, data })
  const now = new Date('2026-11-29T12:00:00Z').getTime()

  it('shows only my partner’s things from the last week, newest first, and counts the new ones', () => {
    const list = inboxItems(
      [
        { kind: 'chat', items: [it_('1', 'b', '2026-11-29T10:00:00Z', { text: 'hi' }), it_('2', 'a', '2026-11-29T11:00:00Z', { text: 'mine' }), it_('3', 'b', '2026-11-01T10:00:00Z', { text: 'old' })] },
        { kind: 'nudge', items: [it_('4', 'b', '2026-11-29T09:00:00Z', { to: 'a' }), it_('5', 'b', '2026-11-29T09:30:00Z', { to: 'someone else' })] },
        { kind: 'poop', items: [it_('6', 'b', '2026-11-29T08:00:00Z', { startAt: '2026-11-29T08:00:00Z', endAt: '2026-11-29T11:30:00Z' })] },
      ],
      'a',
      now,
    )
    expect(list.map((x) => x.item.id)).toEqual(['6', '1', '4'])
    expect(unreadCount(list, '2026-11-29T09:45:00Z')).toBe(2)
    expect(unreadCount(list, null)).toBe(3)
  })
})

import { zodiacOf } from '../features/us/zodiac'

describe('star signs', () => {
  it('finds the sign from a birthday, Capricorn across the new year', () => {
    expect(zodiacOf('1998-12-20')?.name).toBe('Sagittarius')
    expect(zodiacOf('1999-12-25')?.name).toBe('Capricorn')
    expect(zodiacOf('2000-01-05')?.name).toBe('Capricorn')
    expect(zodiacOf('1999-12-10')?.name).toBe('Sagittarius')
    expect(zodiacOf('1997-08-01')?.name).toBe('Leo')
    expect(zodiacOf(null)).toBeNull()
  })
})

import { distanceKm, progress, togetherStreak, windowNow } from '../features/closer/closerLogic'

describe('getting closer', () => {
  const c = (id: string, owner: string, day: string, slot: 'morning' | 'afternoon' | 'night') => ({ id, kind: 'daily_check', owner, visibility: 'shared' as const, createdAt: '', updatedAt: '', data: { day, slot } })

  it('knows the window, with 1 am still counting as last night', () => {
    expect(windowNow(new Date(2026, 10, 30, 8))).toEqual({ slot: 'morning', day: '2026-11-30' })
    expect(windowNow(new Date(2026, 10, 30, 13))).toEqual({ slot: 'afternoon', day: '2026-11-30' })
    expect(windowNow(new Date(2026, 10, 30, 21))).toEqual({ slot: 'night', day: '2026-11-30' })
    expect(windowNow(new Date(2026, 10, 30, 1))).toEqual({ slot: 'night', day: '2026-11-29' })
  })

  it('brings us closer with each check-in, and counts full days in a row', () => {
    const day = '2026-11-30'
    const half = [c('1', 'a', day, 'morning'), c('2', 'b', day, 'morning'), c('3', 'a', day, 'afternoon')]
    expect(progress(half, ['a', 'b'], day)).toBeCloseTo(0.5)
    expect(distanceKm(0.5)).toBe(10_000)
    expect(distanceKm(1)).toBe(0)
    const full = (d: string) => ['morning', 'afternoon', 'night'].flatMap((s, i) => [c(`${d}a${i}`, 'a', d, s as 'morning'), c(`${d}b${i}`, 'b', d, s as 'morning')])
    const items = [...full('2026-11-28'), ...full('2026-11-29'), ...half]
    expect(togetherStreak(items, ['a', 'b'], day)).toBe(2)
  })
})

import { mustDos } from '../features/us/nowLogic'
import { forgottenPoop, poopAt } from '../features/body/bodyLogic'

describe('do now and fixing a poop', () => {
  const it0 = <T,>(owner: string, data: T, createdAt = '2026-11-30T02:00:00Z') => ({ id: Math.random().toString(), owner, data, createdAt, updatedAt: createdAt, visibility: 'shared' as const, kind: 'x' })
  it('lists what I still have to do today, and ticks off what is done', () => {
    const list = mustDos({
      me: 'a', hasPartner: true, today: '2026-11-30', closer: { day: '2026-11-30', slot: 'morning' },
      taps: [it0('a', { day: '2026-11-30' })], checks: [it0('b', { day: '2026-11-30', slot: 'morning' as const })], moods: [], answers: [],
    })
    expect(list.map((x) => `${x.id}:${x.done}`)).toEqual(['love:true', 'closer:false', 'mood:false', 'question:false'])
    expect(mustDos({ me: 'a', hasPartner: false, today: '2026-11-30', closer: { day: '2026-11-30', slot: 'night' }, taps: [], checks: [], moods: [], answers: [] }).map((x) => x.id)).toEqual(['love', 'mood'])
  })
  it('adds a visit afterwards and spots a timer left running', () => {
    const p = poopAt('2026-11-30', '08:15', 7)
    expect((new Date(p.endAt!).getTime() - new Date(p.startAt).getTime()) / 60_000).toBe(7)
    expect(new Date(p.startAt).getHours()).toBe(8)
    expect(p.late).toBe(true)
    const old = it0('a', { startAt: '2026-11-30T01:00:00Z', endAt: null })
    expect(forgottenPoop([old], 'a', new Date('2026-11-30T04:00:00Z'))?.id).toBe(old.id)
    expect(forgottenPoop([old], 'a', new Date('2026-11-30T02:00:00Z'))).toBeNull()
  })
})

import { doneForNow, untickRepeating } from '../features/plan/todoLogic'

describe('a daily to-do ticked off today', () => {
  it('stays ticked today, comes back tomorrow, and can be unticked', () => {
    const todo = { text: 'Vitamins', done: false, assignee: 'both', dueDate: '2026-11-30', repeat: 'daily' as const }
    const ticked = tickRepeating(todo, '2026-11-30', new Date('2026-11-30T09:00:00'))
    expect(ticked.dueDate).toBe('2026-12-01')
    expect(doneForNow(ticked, '2026-11-30')).toBe(true)
    expect(doneForNow(ticked, '2026-12-01')).toBe(false) // tomorrow it's due again
    const item = (d: typeof ticked, id: string) => ({ id, owner: 'a', data: d, createdAt: '2026-11-01', updatedAt: '2026-11-01', visibility: 'shared' as const, kind: 'todo' })
    const other = { text: 'Groceries', done: false, assignee: 'both' }
    expect(sortTodos([item(ticked, '1'), item(other, '2')], '2026-11-30').map((x) => x.id)).toEqual(['2', '1'])
    const back = untickRepeating(ticked, '2026-11-30')
    expect(back.dueDate).toBe('2026-11-30')
    expect(doneForNow(back, '2026-11-30')).toBe(false)
  })
})
