import { todayISO } from '../../lib/dates'
import type { Item, MoodData, MoodLevel } from '../../lib/types'

export interface MoodPoint {
  /** Minutes since midnight, on this phone's clock. */
  minute: number
  level: MoodLevel
  item: Item<MoodData>
}

export interface MoodLine {
  member: string
  points: MoodPoint[]
}

function minuteOfDay(d: Date): number {
  return d.getHours() * 60 + d.getMinutes()
}

/**
 * Today's check-ins for each member, oldest first, plus the hour range to draw:
 * from 6 am (or earlier, if someone checked in earlier) to about an hour after now.
 */
export function todaysMoodLines(moods: Item<MoodData>[], members: string[], now: Date = new Date()) {
  const today = todayISO(now)
  const lines: MoodLine[] = members.map((member) => ({
    member,
    points: moods
      .filter((m) => m.owner === member && todayISO(new Date(m.createdAt)) === today)
      .map((m) => ({ minute: minuteOfDay(new Date(m.createdAt)), level: m.data.level, item: m }))
      .sort((a, b) => a.minute - b.minute),
  }))
  const nowMin = minuteOfDay(now)
  const earliest = Math.min(...lines.flatMap((l) => l.points.map((p) => p.minute)), 6 * 60, nowMin)
  const from = Math.floor(earliest / 60) * 60
  // End a little after now, so today's lines use the full width (at least 6 hours shown).
  const to = Math.min(24 * 60, Math.max(Math.ceil((nowMin + 60) / 60) * 60, from + 6 * 60))
  return { lines, from, to, now: nowMin }
}

/**
 * The steps of one person's mood through the day: each level holds until their next check-in,
 * and the last one holds until now. Returns [minute, level] corners for a step line.
 */
export function stepCorners(points: MoodPoint[], now: number): [number, number][] {
  const corners: [number, number][] = []
  points.forEach((p, i) => {
    if (i > 0) corners.push([p.minute, points[i - 1].level])
    corners.push([p.minute, p.level])
  })
  const last = points.at(-1)
  if (last && now > last.minute) corners.push([now, last.level])
  return corners
}
