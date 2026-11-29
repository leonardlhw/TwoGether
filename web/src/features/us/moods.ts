import type { Item, MoodData, MoodLevel } from '../../lib/types'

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

export const QUICK_REPLIES = ['Sending a hug 🤗', 'Call me? 📞', 'Bringing snacks 🍫', 'Proud of you ✨']
