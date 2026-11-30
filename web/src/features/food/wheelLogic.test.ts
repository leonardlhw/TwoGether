import { describe, expect, it } from 'vitest'
import { pickWeighted, placeWeight } from './wheelLogic'

const place = (again?: 'yes' | 'maybe' | 'no') => ({ id: 'p', kind: 'place', owner: 'a', visibility: 'shared' as const, data: { name: 'Ramen Bar', cuisine: '', price: 2 as const, again }, createdAt: '', updatedAt: '' })
const log = (rating: 0 | 1 | 2 | 3) => ({ id: String(Math.random()), kind: 'meal_log', owner: 'a', visibility: 'shared' as const, data: { date: '2026-11-01', slot: 'dinner' as const, text: 'x', who: 'both', place: 'ramen bar ', photoId: null, rating }, createdAt: '', updatedAt: '' })

describe('smart wheel', () => {
  it('favours places we loved and would eat again', () => {
    expect(placeWeight(place('yes'), [log(3), log(3)], null)).toBeCloseTo(3)
    expect(placeWeight(place('maybe'), [], null)).toBe(0.5)
    expect(placeWeight(place(), [log(2)], 1)).toBeCloseTo(0.4)
  })
  it('picks in proportion to weight', () => {
    expect(pickWeighted([1, 3], 0.2)).toBe(0)
    expect(pickWeighted([1, 3], 0.3)).toBe(1)
    expect(pickWeighted([0, 0], 0.6)).toBe(1)
  })
})
