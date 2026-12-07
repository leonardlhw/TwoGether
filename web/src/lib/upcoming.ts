import { daysBetween, nextYearly, ordinal } from './dates'
import { t } from './i18n'
import type { CountdownData, ISODate, Item, Space } from './types'

export interface Upcoming {
  key: string
  title: string
  date: ISODate
  daysLeft: number
  /** Set for countdowns we added ourselves, which can be removed. */
  itemId?: string
  /** A screen that tapping it opens (a trip opens Trips). */
  tab?: string
}

/** What Coming up needs from a trip: its name and first day ('' when not decided). */
export interface TripDates {
  id: string
  name: string
  emoji: string
  start: ISODate
}

/** Our next anniversary, both birthdays and our own countdowns, soonest first. Past dates are left out. */
/** What Coming up needs from a pet. */
export interface PetDates {
  name: string
  birthday: ISODate | null
  nextVet: ISODate | null
}

export function upcomingDates(space: Space, countdowns: Item<CountdownData>[], today: ISODate, pets: PetDates[] = [], trips: TripDates[] = []): Upcoming[] {
  const list: Upcoming[] = []

  if (space.startDate) {
    const next = nextYearly(space.startDate, today)
    if (next.years > 0) {
      list.push({
        key: 'anniversary',
        title: t('Our {nth} anniversary', { nth: ordinal(next.years) }),
        date: next.date,
        daysLeft: daysBetween(today, next.date),
      })
    }
  }

  for (const member of space.members) {
    if (!member.birthday) continue
    const next = nextYearly(member.birthday, today)
    const title = member.id === space.me ? t('My birthday') : t("{name}'s birthday", { name: member.displayName })
    list.push({ key: `birthday-${member.id}`, title, date: next.date, daysLeft: daysBetween(today, next.date) })
  }

  for (const pet of pets) {
    if (pet.birthday) {
      const next = nextYearly(pet.birthday, today)
      list.push({ key: `pet-birthday-${pet.name}`, title: t("🐾 {name}'s birthday", { name: pet.name }), date: next.date, daysLeft: daysBetween(today, next.date) })
    }
    if (pet.nextVet && daysBetween(today, pet.nextVet) >= 0) {
      list.push({ key: `pet-vet-${pet.name}`, title: t('🏥 Vet visit: {name}', { name: pet.name }), date: pet.nextVet, daysLeft: daysBetween(today, pet.nextVet) })
    }
  }

  for (const c of countdowns) {
    const daysLeft = daysBetween(today, c.data.date)
    if (daysLeft >= 0) list.push({ key: c.id, title: c.data.title, date: c.data.date, daysLeft, itemId: c.id })
  }

  // Our trips with dates, counting down to the day we leave.
  for (const trip of trips) {
    if (!trip.start) continue
    const daysLeft = daysBetween(today, trip.start)
    if (daysLeft >= 0) list.push({ key: `trip-${trip.id}`, title: `${trip.emoji || '✈️'} ${trip.name}`, date: trip.start, daysLeft, tab: 'trips' })
  }

  return list.sort((a, b) => a.daysLeft - b.daysLeft || a.title.localeCompare(b.title))
}
