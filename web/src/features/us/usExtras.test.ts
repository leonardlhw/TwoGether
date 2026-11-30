import { describe, expect, it } from 'vitest'
import { moodDays, topReasons } from './moods'
import { onThisDayPhotos } from './OnThisDay'
import type { Item, MoodData } from '../../lib/types'

const at = (day: string) => new Date(`${day}T10:00:00`).toISOString()
const mood = (owner: string, day: string, level: 1 | 2 | 3 | 4 | 5, reasons?: string[]): Item<MoodData> => ({ id: day + owner + level, kind: 'mood', owner, visibility: 'shared', data: { level, reasons }, createdAt: at(day), updatedAt: at(day) })

describe('mood month', () => {
  it('averages each day and leaves gaps', () => {
    const list = [mood('a', '2026-11-30', 5), mood('a', '2026-11-30', 3), mood('a', '2026-11-28', 1), mood('b', '2026-11-30', 2)]
    const days = moodDays(list, 'a', '2026-11-30', 3)
    expect(days.map((d) => d.level)).toEqual([1, null, 4])
  })
  it('counts reasons since a day', () => {
    const list = [mood('a', '2026-11-30', 2, ['work', 'tired']), mood('a', '2026-11-29', 2, ['work']), mood('a', '2026-10-01', 2, ['money'])]
    expect(topReasons(list, 'a', '2026-11-01')).toEqual([{ key: 'work', count: 2 }, { key: 'tired', count: 1 }])
  })
})

describe('on this day', () => {
  it('finds photos from the same day in earlier years only', () => {
    const item = (day: string, photoId: string, extra = {}) => ({ id: photoId, kind: 'chat', owner: 'a', visibility: 'shared' as const, data: { photoId, ...extra }, createdAt: at(day), updatedAt: at(day) })
    const groups = onThisDayPhotos([{ items: [item('2025-11-30', 'p1'), item('2024-11-30', 'p2'), item('2026-11-30', 'p3'), item('2025-11-29', 'p4'), item('2025-11-30', 'p5', { viewOnce: true })] }], '2026-11-30')
    expect(groups).toEqual([{ years: 1, ids: ['p1'] }, { years: 2, ids: ['p2'] }])
  })
})
