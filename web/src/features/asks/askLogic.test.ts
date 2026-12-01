import { describe, expect, it } from 'vitest'
import { monthScore, waitingForMe } from './askLogic'

const ask = (to: string, answer: string | null, at = '2026-12-01T10:00:00Z', auto = false) => ({ id: Math.random().toString(), kind: 'ask', owner: 'x', visibility: 'shared' as const, data: { title: 't', emoji: '🙋', to, answer: answer as never, answeredAt: answer ? at : null, auto }, createdAt: at, updatedAt: at })

describe('asks', () => {
  it('lists what waits for me', () => {
    expect(waitingForMe([ask('me', null), ask('me', 'yes'), ask('you', null)], 'me')).toHaveLength(1)
  })
  it('scores the month and gives a title', () => {
    const list = [ask('me', 'yes'), ask('me', 'yes'), ask('me', 'yes'), ask('me', 'yes'), ask('me', 'no'), ask('me', 'yes', '2026-11-30T10:00:00Z'), ask('me', 'yes', '2026-12-01T10:00:00Z', true)]
    expect(monthScore(list, 'me', '2026-12')).toEqual({ yes: 4, no: 1, other: 0, title: 'The Yes Queen 👑' })
  })
})
