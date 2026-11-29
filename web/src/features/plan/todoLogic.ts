import { daysBetween } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { ISODate, Item } from '../../lib/types'

export interface TodoData {
  text: string
  done: boolean
  /** A member id, or 'both'. */
  assignee: string
  /** Optional due day and time ('HH:MM'). With a date, a reminder is sent (at the time, or 9 am). */
  dueDate?: ISODate | null
  dueTime?: string | null
}

/** "Today 5:00 PM", "Tomorrow", "Mon 2 Dec", "Overdue · 28 Nov". */
export function dueLabel(d: TodoData, today: ISODate): { text: string; overdue: boolean; soon: boolean } | null {
  if (!d.dueDate) return null
  const days = daysBetween(today, d.dueDate)
  const time = d.dueTime ? new Date(`2000-01-01T${d.dueTime}`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''
  const date = new Date(`${d.dueDate}T12:00:00`).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
  const now = new Date()
  const overdueToday = days === 0 && !!d.dueTime && `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` > d.dueTime
  const overdue = !d.done && (days < 0 || overdueToday)
  const day = days === 0 ? t('Today') : days === 1 ? t('Tomorrow') : days === -1 ? t('Yesterday') : date
  return { text: [overdue ? t('Overdue') : '', day, time].filter(Boolean).join(' · '), overdue, soon: !d.done && days >= 0 && days <= 1 }
}

/** Not done first; among them, those with a due date (soonest first), then the rest newest first. Done last. */
export function sortTodos(list: Item<TodoData>[]): Item<TodoData>[] {
  const key = (x: Item<TodoData>) => `${x.data.dueDate ?? '9999-99-99'}T${x.data.dueTime ?? '99:99'}`
  return [...list].sort((a, b) => {
    if (a.data.done !== b.data.done) return Number(a.data.done) - Number(b.data.done)
    const k = key(a).localeCompare(key(b))
    return k !== 0 ? k : b.createdAt.localeCompare(a.createdAt)
  })
}
