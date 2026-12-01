import { describe, expect, it } from 'vitest'
import { queueAdd, queueRemove, queueUpdate, withPending, clearPending, pendingOps } from './pending'
import type { Item } from './types'

const item = (id: string, text: string): Item<{ text: string }> => ({ id, kind: 'todo', owner: 'a', visibility: 'shared', data: { text }, createdAt: '2026-01-01', updatedAt: '2026-01-01' })

describe('offline changes', () => {
  it('shows adds, edits and deletes on top of the server list', () => {
    clearPending()
    const server = [item('1', 'milk'), item('2', 'eggs')]
    const added = queueAdd('todo', { text: 'bread' }, 'shared')
    queueUpdate(added.id, { text: 'rye bread' })
    queueRemove('2')
    const list = withPending('todo', server, false)!
    expect(list.map((i) => i.data.text)).toEqual(['milk', 'rye bread'])
    expect(withPending('expense', [item('3', 'x')], false)!.length).toBe(1)
    queueRemove(added.id)
    expect(withPending('todo', server, false)!.map((i) => i.data.text)).toEqual(['milk'])
    clearPending()
  })

  it('keeps only the newest version of repeated changes to one item', () => {
    clearPending()
    for (let i = 1; i <= 10; i++) queueUpdate('s1', { readAt: `t${i}` })
    const list = withPending('chat_status', [{ ...item('s1', 'x'), kind: 'chat_status' }] as never, false) as unknown as { data: { readAt: string } }[]
    expect(list[0].data.readAt).toBe('t10')
    expect(pendingOps().length).toBe(1)
    clearPending()
  })
})
