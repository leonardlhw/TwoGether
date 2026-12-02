import { describe, expect, it } from 'vitest'
import { emptyDraft, fromThens, toThens } from './askActions'

describe('Can I? actions', () => {
  it('turns picked actions into records, and back for editing', () => {
    const d = { ...emptyDraft('New shoes'), amount: 'RM 159.90', category: 'Other', date: '2026-12-05', start: '20:00', end: '23:00', statusText: 'Out with friends', statusEmoji: '🍻' }
    const thens = toThens(['money', 'event', 'todo'], d, 'me', 'them', 'New shoes?')
    expect(thens.map((x) => x.kind)).toEqual(['expense', 'event', 'todo'])
    expect(thens[0].data).toMatchObject({ amount: 15990, note: 'New shoes', split: 'personal' })
    expect(thens[1].data).toMatchObject({ title: 'New shoes', date: '2026-12-05', who: 'me', status: { emoji: '🍻', text: 'Out with friends' } })
    expect(thens[2].data).toMatchObject({ assignee: 'them' })
    const back = fromThens(thens, 'New shoes?')
    expect(back.picked).toEqual(['money', 'event', 'todo'])
    expect(back.draft.amount).toBe('159.9')
    expect(back.draft.start).toBe('20:00')
  })

  it('a status runs for its minutes from the YES', () => {
    const [s] = toThens(['status'], { ...emptyDraft(), statusEmoji: '🎮', statusText: 'Gaming', minutes: 60 }, 'me', 'them', 'One more game?')
    expect(s).toEqual({ kind: 'status', data: { emoji: '🎮', text: 'Gaming', textZh: 'Gaming', minutes: 60, until: null } })
  })
})
