import type { Item } from '../../lib/types'
import type { MealLogData } from '../meals/mealLogic'
import type { PlaceData } from './FoodScreen'

/**
 * How likely the smart wheel lands on a place: "would eat again" doubles it, each "loved it" in the
 * meal diary at that place adds a bit, "maybe" halves it, and somewhere we ate in the last 3 days is rarer.
 */
export function placeWeight(place: Item<PlaceData>, logs: Item<MealLogData>[], daysSinceEaten: number | null): number {
  let w = 1
  if (place.data.again === 'yes') w *= 2
  if (place.data.again === 'maybe') w *= 0.5
  const name = place.data.name.trim().toLowerCase()
  const loved = logs.filter((l) => l.data.rating === 3 && (l.data.place ?? '').trim().toLowerCase() === name).length
  w *= 1 + Math.min(loved, 4) * 0.25
  if (daysSinceEaten !== null && daysSinceEaten < 3) w *= 0.4
  return w
}

/** A random index, each chosen in proportion to its weight. */
export function pickWeighted(weights: number[], random = Math.random()): number {
  const total = weights.reduce((s, w) => s + Math.max(0, w), 0)
  if (total <= 0) return Math.floor(random * weights.length)
  let r = random * total
  for (let i = 0; i < weights.length; i++) {
    r -= Math.max(0, weights[i])
    if (r < 0) return i
  }
  return weights.length - 1
}
