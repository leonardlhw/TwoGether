import { daysBetween } from '../../lib/dates'
import type { ISODate } from '../../lib/types'

export interface TripData {
  name: string
  emoji: string
  destination: string
  start: ISODate
  end: ISODate
  /** Cents; 0 = no budget. */
  budget: number
}

export interface PackData {
  tripId: string
  text: string
  done: boolean
  /** 'both' or a member id. */
  who: string
}

export interface TripPlanData {
  tripId: string
  day: ISODate
  /** 'HH:MM' or ''. */
  time: string
  text: string
}

export const PACKING_IDEAS = ['Passport', 'Phone charger', 'Toothbrush', 'Clothes', 'Sunscreen', 'Medicine', 'Power bank', 'Swimsuit', 'Snacks', 'Umbrella']

/** Before, during or after the trip, with a friendly label. */
export function tripPhase(trip: TripData, today: ISODate): { phase: 'upcoming' | 'now' | 'past'; inDays: number; dayOf: number; days: number } {
  const days = daysBetween(trip.start, trip.end) + 1
  const toStart = daysBetween(today, trip.start)
  if (toStart > 0) return { phase: 'upcoming', inDays: toStart, dayOf: 0, days }
  if (daysBetween(today, trip.end) >= 0) return { phase: 'now', inDays: 0, dayOf: -toStart + 1, days }
  return { phase: 'past', inDays: 0, dayOf: 0, days }
}

/** Every day of the trip, in order. */
export function tripDays(trip: TripData): ISODate[] {
  const out: ISODate[] = []
  const d = new Date(`${trip.start}T12:00:00`)
  for (let i = 0; i < 60 && out.length <= daysBetween(trip.start, trip.end); i++) {
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
    d.setDate(d.getDate() + 1)
  }
  return out
}
