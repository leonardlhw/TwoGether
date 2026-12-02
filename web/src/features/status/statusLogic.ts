import type { Item } from '../../lib/types'
import { occursOn, type EventData } from '../../lib/freeTime'

/** What I'm up to right now. A new item each time; the newest one per person counts. */
export interface StatusData {
  emoji: string
  /** In English (a preset's label, or my own words). Empty = I'm free. */
  text: string
  /** The same in Chinese (presets), or my own words again. */
  textZh: string
  /** When it ends on its own (ISO), or null to keep it until I change it. */
  until: string | null
  /** Set by itself: from a repeating status, or from a timetable event (never saved, worked out live). */
  auto?: 'schedule' | 'event'
}

/** A status that comes back on its own: on these days, from this time to that time ("Working, weekdays 9–6"). */
export interface StatusScheduleData {
  emoji: string
  text: string
  textZh: string
  /** 0 = Sunday … 6 = Saturday */
  days: number[]
  /** 'HH:MM', this phone's time. A `to` before `from` runs past midnight. */
  from: string
  to: string
  /** Paused when false. */
  active?: boolean
}

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + (m || 0)
}
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const at = (base: Date, minutes: number) => {
  const d = new Date(base)
  d.setHours(0, 0, 0, 0)
  return d.getTime() + minutes * 60_000
}

/** When this repeating status is on around `now`: [start, end] in ms, or null. Handles windows past midnight. */
export function scheduleWindow(s: StatusScheduleData, now: number): [number, number] | null {
  if (s.active === false || !s.days.length) return null
  const today = new Date(now)
  const from = minutesOf(s.from)
  const to = minutesOf(s.to)
  if (to > from) {
    if (!s.days.includes(today.getDay())) return null
    const start = at(today, from)
    const end = at(today, to)
    return now >= start && now < end ? [start, end] : null
  }
  // Past midnight (e.g. 22:00–02:00): tonight's part, or the end of last night's.
  if (s.days.includes(today.getDay()) && now >= at(today, from)) return [at(today, from), at(today, 24 * 60 + to)]
  const yesterday = new Date(now - 24 * 3_600_000)
  if (s.days.includes(yesterday.getDay()) && now < at(today, to)) return [at(yesterday, from), at(today, to)]
  return null
}

/** A timetable event happening now that sets my status: [start, end, its status], or null. */
export function eventWindow(e: EventData & { status?: Pick<StatusData, 'emoji' | 'text' | 'textZh'> | null }, member: string, now: number): [number, number] | null {
  if (!e.status || (e.who !== member && e.who !== 'both')) return null
  const today = new Date(now)
  if (!occursOn(e, localDay(today))) return null
  const start = at(today, minutesOf(e.start))
  const end = at(today, minutesOf(e.end))
  return end > start && now >= start && now < end ? [start, end] : null
}

/**
 * What someone is up to now. A status set by hand wins; then a timetable event with a status; then a
 * repeating status. Saying "I'm free" by hand during an event or a schedule turns it off for that time.
 */
export function effectiveStatus(
  statuses: Item<StatusData>[] | null | undefined,
  schedules: Item<StatusScheduleData>[] | null | undefined,
  events: Item<EventData & { status?: Pick<StatusData, 'emoji' | 'text' | 'textZh'> | null }>[] | null | undefined,
  member: string,
  now = Date.now(),
): Item<StatusData> | null {
  const manual = currentStatus(statuses, member, now)
  if (manual) return manual
  let auto: { start: number; end: number; s: Pick<StatusData, 'emoji' | 'text' | 'textZh'>; source: 'event' | 'schedule' } | null = null
  for (const e of events ?? []) {
    const w = eventWindow(e.data, member, now)
    if (w && e.data.status) auto = { start: w[0], end: w[1], s: e.data.status, source: 'event' }
  }
  if (!auto) {
    for (const sc of schedules ?? []) {
      if (sc.owner !== member) continue
      const w = scheduleWindow(sc.data, now)
      if (w) auto = { start: w[0], end: w[1], s: sc.data, source: 'schedule' }
    }
  }
  if (!auto) return null
  // "I'm free" said by hand since this started: free until it comes round again.
  const latest = (statuses ?? []).filter((x) => x.owner === member).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  if (latest && !latest.data.text.trim() && new Date(latest.createdAt).getTime() >= auto.start) return null
  const startIso = new Date(auto.start).toISOString()
  return {
    id: `auto-${auto.source}-${auto.start}`,
    kind: 'status',
    owner: member,
    visibility: 'shared',
    createdAt: startIso,
    updatedAt: startIso,
    data: { emoji: auto.s.emoji, text: auto.s.text, textZh: auto.s.textZh, until: new Date(auto.end).toISOString(), auto: auto.source },
  } as Item<StatusData>
}

export const STATUS_PRESETS: { emoji: string; text: string; zh: string }[] = [
  { emoji: '💼', text: 'In a meeting', zh: '开会中' },
  { emoji: '🎻', text: 'At rehearsal', zh: '排练中' },
  { emoji: '💻', text: 'Working', zh: '工作中' },
  { emoji: '📞', text: 'On a call', zh: '通话中' },
  { emoji: '📚', text: 'Studying', zh: '学习中' },
  { emoji: '🚗', text: 'Driving', zh: '开车中' },
  { emoji: '🏋️', text: 'At the gym', zh: '健身中' },
  { emoji: '🍽️', text: 'Eating', zh: '吃饭中' },
  { emoji: '😴', text: 'Napping', zh: '午睡中' },
  { emoji: '🛁', text: 'Showering', zh: '洗澡中' },
]

/** How long a status lasts, in minutes (0 = until I change it). */
export const STATUS_DURATIONS = [30, 60, 120, 180, 0]

/** Someone's current status, or null when they're free (cleared, expired, or never set). */
export function currentStatus(items: Item<StatusData>[] | null | undefined, member: string, now = Date.now()): Item<StatusData> | null {
  const latest = (items ?? []).filter((s) => s.owner === member).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  if (!latest || !latest.data.text.trim()) return null
  if (latest.data.until && new Date(latest.data.until).getTime() <= now) return null
  // A status with no end still fades after 12 hours, so a forgotten "In a meeting" doesn't stay for days.
  // (One with a chosen end, even days away, lasts until then.)
  if (!latest.data.until && now - new Date(latest.createdAt).getTime() > 12 * 3_600_000) return null
  return latest
}

export function statusText(s: StatusData, lang: 'en' | 'zh'): string {
  return lang === 'zh' ? s.textZh || s.text : s.text
}

export function untilFrom(minutes: number, now = Date.now()): string | null {
  return minutes > 0 ? new Date(now + minutes * 60_000).toISOString() : null
}

/** A good status for an event, from its name ("Work shift" → Working, "Lecture" → Studying), or null. */
export function suggestStatus(title: string): (typeof STATUS_PRESETS)[number] | null {
  const tt = title.toLowerCase()
  const find = (text: string) => STATUS_PRESETS.find((p) => p.text === text) ?? null
  if (/meeting|会议|开会/.test(tt)) return find('In a meeting')
  if (/rehearsal|排练|orchestra|band/.test(tt)) return find('At rehearsal')
  if (/class|lecture|tutorial|exam|study|lesson|课|考试|学习|补习/.test(tt)) return find('Studying')
  if (/gym|workout|run|yoga|swim|badminton|健身|跑步|瑜伽|游泳|羽毛球/.test(tt)) return find('At the gym')
  if (/drive|driving|commute|开车|通勤/.test(tt)) return find('Driving')
  if (/call|interview|电话|面试/.test(tt)) return find('On a call')
  if (/work|shift|office|上班|工作|值班/.test(tt)) return find('Working')
  return null
}
