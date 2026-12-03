import type { Item } from '../../lib/types'

/** A note: just for me (private) or shared with my partner (both of us can edit it). */
export interface NoteData {
  title: string
  body: string
  pinned?: boolean
}

export type NoteFilter = 'all' | 'mine' | 'shared'

/** The title, or the first line of the words when there's no title. */
export function noteTitle(d: NoteData): string {
  return d.title.trim() || d.body.trim().split('\n')[0].slice(0, 80)
}

/** The words after the title line, for the preview. */
export function notePreview(d: NoteData): string {
  const body = d.body.trim()
  if (d.title.trim()) return body
  const lines = body.split('\n')
  return lines.slice(1).join('\n').trim()
}

/** Which notes to show: pinned first, then the most recently changed; filtered and searched. */
export function visibleNotes(list: Item<NoteData>[], filter: NoteFilter, query: string): Item<NoteData>[] {
  const q = query.trim().toLowerCase()
  return list
    .filter((n) => (filter === 'mine' ? n.visibility === 'private' : filter === 'shared' ? n.visibility === 'shared' : true))
    .filter((n) => !q || `${n.data.title}\n${n.data.body}`.toLowerCase().includes(q))
    .sort((a, b) => Number(!!b.data.pinned) - Number(!!a.data.pinned) || b.updatedAt.localeCompare(a.updatedAt))
}
