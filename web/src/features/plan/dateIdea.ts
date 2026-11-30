import type { ISODate, Item } from '../../lib/types'
import type { BucketData } from '../bucket/BucketScreen'
import { canDoOn } from '../bucket/bucketDays'
import { MATCH_IDEAS, matches, type SwipeData } from '../match/matchLogic'
import { toMinutes } from '../../lib/freeTime'

export interface DateIdea {
  title: string
  emoji: string
  /** Where it came from: a date we both swiped right on, our bucket list, or a ready-made idea. */
  from: 'match' | 'bucket' | 'idea'
}

/**
 * Something to do in a free slot together of at least 2 hours: a date we both matched on first,
 * then our bucket list (on a day it can be done), then a ready-made idea. Stable for a given day,
 * so it doesn't jump around while you look.
 */
export function ideaFor(
  day: ISODate,
  slot: { start: string; end: string },
  bucket: Item<BucketData>[],
  swipes: Item<SwipeData>[],
  me: string,
  partner: string | undefined,
): DateIdea | null {
  if (toMinutes(slot.end) - toMinutes(slot.start) < 120) return null
  const seed = [...day].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
  const matched = matches(swipes, me, partner)
  if (matched.length) {
    const m = matched[seed % matched.length].data
    return { title: m.title, emoji: m.emoji, from: 'match' }
  }
  const date = new Date(`${day}T12:00:00`)
  const open = bucket.filter((b) => !b.data.done && canDoOn(b.data.days, date))
  if (open.length) {
    const b = open[seed % open.length].data
    return { title: b.title, emoji: b.emoji, from: 'bucket' }
  }
  const idea = MATCH_IDEAS[seed % MATCH_IDEAS.length]
  return { ...idea, from: 'idea' }
}
