import { daysBetween } from '../../lib/dates'
import type { ISODate } from '../../lib/types'

export interface TripData {
  name: string
  emoji: string
  destination: string
  /** '' when we don't know the dates yet. */
  start: ISODate
  end: ISODate
  /** Optional: when we leave on the first day and get back on the last ('HH:MM'). */
  startTime?: string | null
  endTime?: string | null
  /** Cents; 0 = no budget. */
  budget: number
  /** The money used there ("JPY"), if not ours; and how many of it make 1 of ours (1 RM = 33 JPY → 33). */
  currency?: string | null
  perHome?: number | null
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
  /** Where, for Maps (optional; the plan's words are used if empty). */
  place?: string
}

/** A Maps link (Apple Maps on iPhone, Google Maps elsewhere) for a place, near the trip's destination. */
export function mapsLink(place: string, destination = ''): string {
  const q = [place.trim(), destination.trim()].filter(Boolean).join(', ')
  const apple = typeof navigator !== 'undefined' && /iPhone|iPad|Macintosh/.test(navigator.userAgent)
  return apple ? `https://maps.apple.com/?q=${encodeURIComponent(q)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
}

type Any = Record<string, unknown>
/** Photos we shared during the trip (start to end, on this phone's days): chat, moments, meals, memories. */
export function tripPhotos(
  sources: { items: { data: Any; createdAt: string }[] | null; day?: (i: { data: Any; createdAt: string }) => string; many?: boolean }[],
  start: ISODate,
  end: ISODate,
): string[] {
  const out: { id: string; at: string }[] = []
  const local = (iso: string) => {
    const d = new Date(iso)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  for (const { items, day, many } of sources) {
    for (const i of items ?? []) {
      const d = i.data
      if (d.viewOnce) continue
      const when = day?.(i) ?? local(i.createdAt)
      if (when < start || when > end) continue
      const ids = many ? (Array.isArray(d.photoIds) ? (d.photoIds as string[]) : []) : typeof d.photoId === 'string' ? [d.photoId] : []
      for (const id of ids) out.push({ id, at: `${when}${i.createdAt}` })
    }
  }
  return [...new Set(out.sort((a, b) => a.at.localeCompare(b.at)).map((x) => x.id))]
}

export const PACKING_IDEAS = ['Passport', 'Phone charger', 'Toothbrush', 'Clothes', 'Sunscreen', 'Medicine', 'Power bank', 'Swimsuit', 'Snacks', 'Umbrella']

/** We know when it is (a trip can be saved before we pick the dates). */
export const hasDates = (trip: TripData) => !!trip.start

/** Before, during or after the trip, with a friendly label. No dates yet: 'someday'. */
export function tripPhase(trip: TripData, today: ISODate): { phase: 'someday' | 'upcoming' | 'now' | 'past'; inDays: number; dayOf: number; days: number } {
  if (!hasDates(trip)) return { phase: 'someday', inDays: 0, dayOf: 0, days: 0 }
  trip = { ...trip, end: trip.end || trip.start }
  const days = daysBetween(trip.start, trip.end) + 1
  const toStart = daysBetween(today, trip.start)
  if (toStart > 0) return { phase: 'upcoming', inDays: toStart, dayOf: 0, days }
  if (daysBetween(today, trip.end) >= 0) return { phase: 'now', inDays: 0, dayOf: -toStart + 1, days }
  return { phase: 'past', inDays: 0, dayOf: 0, days }
}

/** Every day of the trip, in order. */
export function tripDays(trip: TripData): ISODate[] {
  const out: ISODate[] = []
  if (!hasDates(trip)) return out
  trip = { ...trip, end: trip.end || trip.start }
  const d = new Date(`${trip.start}T12:00:00`)
  for (let i = 0; i < 60 && out.length <= daysBetween(trip.start, trip.end); i++) {
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
    d.setDate(d.getDate() + 1)
  }
  return out
}

/** Sort order: trips with dates by start, those without after them. */
export const tripSortKey = (trip: TripData) => trip.start || '9999'

/** A trip amount in our own money (cents), from cents in the trip's money. */
export function toHome(localCents: number, perHome: number): number {
  return Math.round(localCents / perHome)
}
