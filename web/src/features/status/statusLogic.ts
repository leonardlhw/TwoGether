import type { Item } from '../../lib/types'

/** What I'm up to right now. A new item each time; the newest one per person counts. */
export interface StatusData {
  emoji: string
  /** In English (a preset's label, or my own words). Empty = I'm free. */
  text: string
  /** The same in Chinese (presets), or my own words again. */
  textZh: string
  /** When it ends on its own (ISO), or null to keep it until I change it. */
  until: string | null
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
