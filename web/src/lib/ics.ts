import type { EventData } from './freeTime'
import type { ISODate } from './types'

/**
 * Reads a calendar file (.ics, as exported by Apple/Google Calendar) into timetable plans:
 * timed events from `from` on (all-day ones are skipped), weekly repeats kept as weekly.
 */
export function parseIcs(text: string, who: string, from: ISODate, until: ISODate): EventData[] {
  // Long lines are folded: a line starting with a space continues the one before.
  const lines = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/)
  const out: EventData[] = []
  let cur: Record<string, string> | null = null
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') cur = {}
    else if (line === 'END:VEVENT') {
      if (cur) {
        const e = toEvent(cur, who, from, until)
        if (e) out.push(e)
      }
      cur = null
    } else if (cur) {
      const i = line.indexOf(':')
      if (i > 0) {
        const name = line.slice(0, i).split(';')[0].toUpperCase()
        if (!(name in cur)) cur[name] = line.slice(i + 1)
      }
    }
  }
  return out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
}

function toEvent(v: Record<string, string>, who: string, from: ISODate, until: ISODate): EventData | null {
  const start = when(v.DTSTART)
  const end = when(v.DTEND) ?? (start ? { ...start, time: plusHour(start.time) } : null)
  if (!start || !start.time || !end?.time) return null // all-day or unreadable
  const title = unescape(v.SUMMARY ?? '').trim().slice(0, 60) || 'Busy'
  const rule = v.RRULE ?? ''
  const weekly = /FREQ=WEEKLY/.test(rule) && !/INTERVAL=([2-9]|\d\d)/.test(rule)
  const ruleUntil = /UNTIL=(\d{8})/.exec(rule)?.[1]
  const repeatUntil = ruleUntil ? `${ruleUntil.slice(0, 4)}-${ruleUntil.slice(4, 6)}-${ruleUntil.slice(6, 8)}` : null
  if (weekly) {
    if (repeatUntil && repeatUntil < from) return null
    if (start.date > until) return null
  } else if (start.date < from || start.date > until) return null
  const endTime = end.date === start.date && end.time > start.time ? end.time : '23:59'
  return { title, date: start.date, start: start.time, end: endTime, who, repeat: weekly ? 'weekly' : 'none', until: weekly ? repeatUntil : null }
}

/** '20261201T090000' (local) or '20261201T010000Z' (UTC, shown in this phone's time). */
function when(value: string | undefined): { date: ISODate; time: string | null } | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/.exec(value ?? '')
  if (!m) return null
  if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: null }
  if (m[7]) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]))
    const pad = (n: number) => String(n).padStart(2, '0')
    return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }
  }
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` }
}

const plusHour = (time: string | null) => (time ? `${String(Math.min(23, Number(time.slice(0, 2)) + 1)).padStart(2, '0')}:${time.slice(3)}` : null)
const unescape = (s: string) => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1')
