import { t } from '../../lib/i18n'

/** Days of the week something can be done (0 = Sunday … 6 = Saturday). Empty or missing = any day. */
export type Days = number[]

export const DAY_PRESETS: { label: string; days: Days }[] = [
  { label: 'Any day', days: [] },
  { label: 'Weekdays', days: [1, 2, 3, 4, 5] },
  { label: 'Weekends', days: [0, 6] },
  { label: 'Sundays only', days: [0] },
  { label: 'Saturdays only', days: [6] },
]

const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const DAY_SHORT = SHORT

const same = (a: Days, b: Days) => a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i])

export function canDoOn(days: Days | null | undefined, date = new Date()): boolean {
  return !days?.length || days.includes(date.getDay())
}

/** "Sundays only", "Weekends", "Mon, Wed, Fri", or null for any day. */
export function daysLabel(days: Days | null | undefined): string | null {
  if (!days?.length || days.length === 7) return null
  const preset = DAY_PRESETS.find((p) => p.days.length && same(p.days, days))
  if (preset) return t(preset.label)
  return [...days].sort().map((d) => t(SHORT[d])).join(', ')
}
