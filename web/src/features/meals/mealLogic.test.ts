import { describe, expect, it } from 'vitest'
import { mealPhotos, slotForClock } from './mealLogic'

describe('meal from the time of day', () => {
  it('follows the agreed hours', () => {
    expect(slotForClock('04:00')).toBe('breakfast')
    expect(slotForClock('11:29')).toBe('breakfast')
    expect(slotForClock('11:30')).toBe('lunch')
    expect(slotForClock('16:59')).toBe('lunch')
    expect(slotForClock('17:00')).toBe('dinner')
    expect(slotForClock('21:59')).toBe('dinner')
    expect(slotForClock('22:00')).toBe('supper')
    expect(slotForClock('03:59')).toBe('supper')
  })
  it('never picks snacks by itself', () => {
    for (let h = 0; h < 24; h++) for (const m of [0, 30]) expect(slotForClock(`${String(h).padStart(2, '0')}:${m === 0 ? '00' : '30'}`)).not.toBe('snack')
  })
})

describe('mealPhotos', () => {
  it('reads every photo, and the single photo of older meals', () => {
    expect(mealPhotos({ photoId: 'a', photoIds: ['a', 'b', 'c'] })).toEqual(['a', 'b', 'c'])
    expect(mealPhotos({ photoId: 'a' })).toEqual(['a'])
    expect(mealPhotos({ photoId: null, photoIds: [] })).toEqual([])
  })
})
