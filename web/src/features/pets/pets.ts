import type { ISODate } from '../../lib/types'

export interface PetData {
  name: string
  species: string
  birthday: ISODate | null
  photoId: string | null
  /** Next vet visit; shows in "Coming up". */
  nextVet: ISODate | null
}

/** One care action: fed, walked, medicine... */
export interface PetCareData {
  petId: string
  type: string
}

export interface PetPhotoData {
  petId: string
  photoId: string
}

export const SPECIES: { value: string; emoji: string }[] = [
  { value: 'Dog', emoji: '🐶' },
  { value: 'Cat', emoji: '🐱' },
  { value: 'Rabbit', emoji: '🐰' },
  { value: 'Hamster', emoji: '🐹' },
  { value: 'Bird', emoji: '🐦' },
  { value: 'Fish', emoji: '🐟' },
  { value: 'Turtle', emoji: '🐢' },
  { value: 'Other', emoji: '🐾' },
]

export const CARE: { type: string; emoji: string; label: string }[] = [
  { type: 'fed', emoji: '🍖', label: 'Fed' },
  { type: 'water', emoji: '💧', label: 'Fresh water' },
  { type: 'walk', emoji: '🦮', label: 'Walk' },
  { type: 'play', emoji: '🎾', label: 'Play' },
  { type: 'meds', emoji: '💊', label: 'Medicine' },
  { type: 'bath', emoji: '🛁', label: 'Bath' },
  { type: 'litter', emoji: '🧹', label: 'Clean up' },
  { type: 'vet', emoji: '🏥', label: 'Vet' },
]

export function speciesEmoji(species: string): string {
  return SPECIES.find((s) => s.value === species)?.emoji ?? '🐾'
}

export function careFor(type: string) {
  return CARE.find((c) => c.type === type) ?? { type, emoji: '🐾', label: type }
}

/** Age in whole years and months on `today`, e.g. { years: 2, months: 3 }. */
export function petAge(birthday: ISODate, today: ISODate): { years: number; months: number } {
  const [by, bm, bd] = birthday.split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)
  let months = (ty - by) * 12 + (tm - bm) - (td < bd ? 1 : 0)
  if (months < 0) months = 0
  return { years: Math.floor(months / 12), months: months % 12 }
}
