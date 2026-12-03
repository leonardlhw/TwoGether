import { describe, expect, it } from 'vitest'
import { notePreview, noteTitle, visibleNotes, type NoteData } from './notesLogic'
import type { Item } from '../../lib/types'

const note = (id: string, data: Partial<NoteData>, visibility: 'private' | 'shared' = 'private', updatedAt = '2026-12-01T00:00:00Z'): Item<NoteData> => ({
  id,
  kind: 'note',
  owner: 'me',
  visibility,
  data: { title: '', body: '', ...data },
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt,
})

describe('notes', () => {
  it('uses the first line as the title when there is none', () => {
    expect(noteTitle({ title: '', body: 'Gift ideas\nflowers\nbook' })).toBe('Gift ideas')
    expect(notePreview({ title: '', body: 'Gift ideas\nflowers\nbook' })).toBe('flowers\nbook')
    expect(noteTitle({ title: 'Trip', body: 'pack' })).toBe('Trip')
    expect(notePreview({ title: 'Trip', body: 'pack' })).toBe('pack')
  })

  it('shows pinned first, then the latest changed, filtered and searched', () => {
    const list = [
      note('a', { body: 'old one' }, 'private', '2026-11-01T00:00:00Z'),
      note('b', { body: 'new one' }, 'shared', '2026-12-02T00:00:00Z'),
      note('c', { body: 'pinned', pinned: true }, 'private', '2026-10-01T00:00:00Z'),
    ]
    expect(visibleNotes(list, 'all', '').map((n) => n.id)).toEqual(['c', 'b', 'a'])
    expect(visibleNotes(list, 'mine', '').map((n) => n.id)).toEqual(['c', 'a'])
    expect(visibleNotes(list, 'shared', '').map((n) => n.id)).toEqual(['b'])
    expect(visibleNotes(list, 'all', 'NEW').map((n) => n.id)).toEqual(['b'])
  })
})
