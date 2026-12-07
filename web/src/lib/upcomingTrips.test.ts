import { describe, expect, it } from 'vitest'
import { upcomingDates } from './upcoming'

const space = { me: 'a', members: [], startDate: null } as never

describe('trips in Coming up', () => {
  it('counts down to the day we leave, opening Trips', () => {
    const list = upcomingDates(space, [], '2026-12-07', [], [
      { id: '1', name: 'Penang', emoji: '🏝️', start: '2026-12-12' },
      { id: '2', name: 'Japan someday', emoji: '🗾', start: '' }, // no dates yet
      { id: '3', name: 'Past', emoji: '', start: '2026-12-01' },
    ])
    expect(list).toEqual([{ key: 'trip-1', title: '🏝️ Penang', date: '2026-12-12', daysLeft: 5, tab: 'trips' }])
  })
})
