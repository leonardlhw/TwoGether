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
}

/** Our next anniversary, both birthdays and our own countdowns, soonest first. Past dates are left out. */
export function upcomingDates(space: Space, countdowns: Item<CountdownData>[], today: ISODate): Upcoming[] {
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

  for (const c of countdowns) {
    const daysLeft = daysBetween(today, c.data.date)
    if (daysLeft >= 0) list.push({ key: c.id, title: c.data.title, date: c.data.date, daysLeft, itemId: c.id })
  }

  return list.sort((a, b) => a.daysLeft - b.daysLeft || a.title.localeCompare(b.title))
}
