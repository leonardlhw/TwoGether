import type { ISODate, Item, MoodData, MoodLevel } from '../../lib/types'
import { addDays, todayISO } from '../../lib/dates'
import { t } from '../../lib/i18n'

export const MOODS: { level: MoodLevel; face: string; label: string }[] = [
  { level: 1, face: '😣', label: 'Rough' },
  { level: 2, face: '😕', label: 'Low' },
  { level: 3, face: '😐', label: 'Okay' },
  { level: 4, face: '🙂', label: 'Good' },
  { level: 5, face: '😄', label: 'Great' },
]

export function moodFor(level: MoodLevel) {
  return MOODS.find((m) => m.level === level) ?? MOODS[2]
}

/** The newest mood a person logged, from a newest-first list. */
export function latestMood(moods: Item<MoodData>[] | null, owner: string): Item<MoodData> | null {
  return moods?.find((m) => m.owner === owner) ?? null
}

export function quickReplies() {
  return [t('Sending a hug 🤗'), t('Call me? 📞'), t('Bringing snacks 🍫'), t('Proud of you ✨')]
}

/** What a mood is about. Tapped when checking in; counted in the 30-day chart. */
export const MOOD_REASONS: { key: string; emoji: string; label: string }[] = [
  { key: 'work', emoji: '💼', label: 'Work' },
  { key: 'study', emoji: '📚', label: 'Study' },
  { key: 'tired', emoji: '😴', label: 'Tired' },
  { key: 'sick', emoji: '🤒', label: 'Not well' },
  { key: 'family', emoji: '👨‍👩‍👧', label: 'Family' },
  { key: 'friends', emoji: '🧑‍🤝‍🧑', label: 'Friends' },
  { key: 'money', emoji: '💸', label: 'Money' },
  { key: 'missing', emoji: '🥺', label: 'Missing you' },
  { key: 'us', emoji: '💞', label: 'Us' },
  { key: 'food', emoji: '🍜', label: 'Food' },
  { key: 'weather', emoji: '🌧️', label: 'Weather' },
  { key: 'news', emoji: '🎉', label: 'Good news' },
]

export const reasonOf = (key: string) => MOOD_REASONS.find((r) => r.key === key)

/** One person's average mood for each of the last `days` days (oldest first), null on days without a check-in. */
export function moodDays(moods: Item<MoodData>[], owner: string, today: ISODate, days = 30): { day: ISODate; level: number | null }[] {
  const sums = new Map<string, { total: number; n: number }>()
  for (const m of moods) {
    if (m.owner !== owner) continue
    const day = todayISO(new Date(m.createdAt))
    const s = sums.get(day) ?? { total: 0, n: 0 }
    s.total += m.data.level
    s.n++
    sums.set(day, s)
  }
  return Array.from({ length: days }, (_, i) => {
    const day = addDays(today, i - days + 1)
    const s = sums.get(day)
    return { day, level: s ? s.total / s.n : null }
  })
}

/** The reasons someone gave most since `from`, most common first. */
export function topReasons(moods: Item<MoodData>[], owner: string, from: ISODate, limit = 3): { key: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const m of moods) {
    if (m.owner !== owner || todayISO(new Date(m.createdAt)) < from) continue
    for (const r of m.data.reasons ?? []) counts.set(r, (counts.get(r) ?? 0) + 1)
  }
  return [...counts.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count).slice(0, limit)
}
