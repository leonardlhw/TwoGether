import { daysBetween } from '../../lib/dates'
import { appLocale, t } from '../../lib/i18n'
import type { ISODate, Item } from '../../lib/types'

export interface TodoData {
  text: string
  done: boolean
  /** A member id, or 'both'. */
  assignee: string
  /** Optional due day and time ('HH:MM'). With a date, a reminder is sent (at the time, or 9 am). */
  dueDate?: ISODate | null
  dueTime?: string | null
  /** Comes back after it's ticked off: on its next day (the date moves on, it stays not done). */
  repeat?: Repeat | null
  /** When a repeating to-do was last ticked off (ISO time). */
  lastDoneAt?: string | null
  /** When a one-off to-do was ticked off (ISO time). */
  doneAt?: string | null
  /** Every time a repeating to-do was ticked off (newest last, the last 60), for the history. */
  doneLog?: string[]
  /** Extra reminders before the time, in minutes (60, 30, 10, 5). Only with a time. */
  remindBefore?: number[]
  /** A checklist inside the to-do ("pack: passport, charger…"). */
  steps?: TodoStep[]
}

export interface TodoStep {
  text: string
  done: boolean
}

export type Repeat = 'daily' | 'weekdays' | 'weekends' | 'weekly' | 'monthly'

export const REPEATS: { value: Repeat | ''; label: string }[] = [
  { value: '', label: 'Doesn’t repeat' },
  { value: 'daily', label: 'Every day' },
  { value: 'weekdays', label: 'Every weekday (Mon–Fri)' },
  { value: 'weekends', label: 'Every weekend (Sat & Sun)' },
  { value: 'weekly', label: 'Every week' },
  { value: 'monthly', label: 'Every month' },
]

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const at = (day: ISODate) => new Date(`${day}T12:00:00`)

/** Does this day fit the pattern? (weekly and monthly fit any day: they step from their own date) */
function fits(day: Date, repeat: Repeat) {
  const w = day.getDay()
  if (repeat === 'weekdays') return w >= 1 && w <= 5
  if (repeat === 'weekends') return w === 0 || w === 6
  return true
}

/** The first day on or after `day` that fits (e.g. a weekday to-do set on Saturday starts Monday). */
export function alignToRepeat(day: ISODate, repeat: Repeat): ISODate {
  const d = at(day)
  while (!fits(d, repeat)) d.setDate(d.getDate() + 1)
  return iso(d)
}

/** The next day after `after` that a repeating to-do is due, counting from its own date `from`. */
export function nextDue(from: ISODate, repeat: Repeat, after: ISODate): ISODate {
  const d = at(from)
  const step = () => {
    if (repeat === 'weekly') d.setDate(d.getDate() + 7)
    else if (repeat === 'monthly') {
      const want = at(from).getDate()
      d.setDate(1)
      d.setMonth(d.getMonth() + 1)
      d.setDate(Math.min(want, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
    } else d.setDate(d.getDate() + 1)
  }
  do step()
  while (iso(d) <= after || !fits(d, repeat))
  return iso(d)
}

/** Ticking off a repeating to-do: it moves to its next day after today (or after its date, if that's later). */
export function tickRepeating(d: TodoData, today: ISODate, now = new Date()): TodoData {
  const from = d.dueDate ?? today
  const after = from > today ? from : today
  return { ...d, done: false, dueDate: nextDue(from, d.repeat!, after), lastDoneAt: now.toISOString(), doneLog: [...(d.doneLog ?? []), now.toISOString()].slice(-60) }
}

/**
 * A repeating to-do I ticked off today: it shows as done (ticked) for the rest of today, and
 * its next one only appears on its own day.
 */
export function doneForNow(d: TodoData, today: ISODate): boolean {
  if (!d.repeat || !d.lastDoneAt || !d.dueDate || d.dueDate <= today) return false
  const at = new Date(d.lastDoneAt)
  const doneDay = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`
  return doneDay === today
}

/** Unticking it again the same day: back to today, not done. */
export function untickRepeating(d: TodoData, today: ISODate): TodoData {
  // Untick today's: take back today's entry in the history too.
  const log = [...(d.doneLog ?? [])]
  if (log.length && iso(new Date(log[log.length - 1])) === today) log.pop()
  return { ...d, done: false, dueDate: today, lastDoneAt: null, doneLog: log }
}

/** Done, or a repeating one already done for today. */
export function isDone(d: TodoData, today: ISODate): boolean {
  return d.done || doneForNow(d, today)
}

/** "Today 5:00 PM", "Tomorrow", "Mon 2 Dec", "Overdue · 28 Nov". */
export function dueLabel(d: TodoData, today: ISODate): { text: string; overdue: boolean; soon: boolean } | null {
  if (!d.dueDate) return null
  const days = daysBetween(today, d.dueDate)
  const time = d.dueTime ? new Date(`2000-01-01T${d.dueTime}`).toLocaleTimeString(appLocale(), { hour: 'numeric', minute: '2-digit' }) : ''
  const date = new Date(`${d.dueDate}T12:00:00`).toLocaleDateString(appLocale(), { weekday: 'short', day: 'numeric', month: 'short' })
  const now = new Date()
  const overdueToday = days === 0 && !!d.dueTime && `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` > d.dueTime
  const overdue = !d.done && (days < 0 || overdueToday)
  const day = days === 0 ? t('Today') : days === 1 ? t('Tomorrow') : days === -1 ? t('Yesterday') : date
  return { text: [overdue ? t('Overdue') : '', day, time].filter(Boolean).join(' · '), overdue, soon: !d.done && days >= 0 && days <= 1 }
}

/** Not done first; among them, those with a due date (soonest first), then the rest newest first. Done last. */
export function sortTodos(list: Item<TodoData>[], today: ISODate = iso(new Date())): Item<TodoData>[] {
  const key = (x: Item<TodoData>) => `${x.data.dueDate ?? '9999-99-99'}T${x.data.dueTime ?? '99:99'}`
  return [...list].sort((a, b) => {
    const da = isDone(a.data, today)
    const db = isDone(b.data, today)
    if (da !== db) return Number(da) - Number(db)
    const k = key(a).localeCompare(key(b))
    return k !== 0 ? k : b.createdAt.localeCompare(a.createdAt)
  })
}

export const EARLY = [60, 30, 10, 5]

/** "1 h", "30 min". */
export function earlyLabel(min: number): string {
  return min >= 60 ? t('{n} h', { n: min / 60 }) : t('{n} min', { n: min })
}

/** A one-off to-do ticked off before today: it leaves the list and lives in the history. */
export function inHistory(x: Item<TodoData>, today: ISODate): boolean {
  if (!x.data.done || x.data.repeat) return false
  return iso(new Date(x.data.doneAt ?? x.updatedAt)) < today
}

export interface HistoryEntry {
  todo: Item<TodoData>
  at: string
}

/** Everything finished, newest first: one-off to-dos when ticked, and each time a repeating one was done. */
export function todoHistory(list: Item<TodoData>[]): HistoryEntry[] {
  const out: HistoryEntry[] = []
  for (const x of list) {
    if (x.data.repeat) for (const at of x.data.doneLog ?? (x.data.lastDoneAt ? [x.data.lastDoneAt] : [])) out.push({ todo: x, at })
    else if (x.data.done) out.push({ todo: x, at: x.data.doneAt ?? x.updatedAt })
  }
  return out.sort((a, b) => b.at.localeCompare(a.at))
}

/** Only the person a to-do is for ticks it (either of us for "both"); the other one can just look. */
export function canTick(d: { assignee: string }, me: string): boolean {
  return !d.assignee || d.assignee === 'both' || d.assignee === me
}
/** Change or delete it: whoever wrote it, or whoever it's for. */
export function canEditTodo(item: { owner: string; data: { assignee: string } }, me: string): boolean {
  return item.owner === me || canTick(item.data, me)
}

/** To-dos due today that are still not done and are mine or for both of us (the Plan tab's badge). */
export function dueTodayCount(todos: Item<TodoData>[] | null | undefined, me: string, today: ISODate): number {
  return (todos ?? []).filter((x) => !x.data.done && x.data.dueDate === today && (x.data.assignee === me || x.data.assignee === 'both')).length
}
