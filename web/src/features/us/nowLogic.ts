import { todayISO } from '../../lib/dates'
import type { ISODate, Item, MoodData } from '../../lib/types'
import { answersFor, type AnswerData } from '../question/questionLogic'
import { checkedIn, type DailyCheckData, type Window } from '../closer/closerLogic'
import type { LoveTapData } from './loveLogic'

export type MustDoId = 'love' | 'closer' | 'mood' | 'question'

export interface MustDo {
  id: MustDoId
  done: boolean
}

/**
 * The little things to do every day, in order: the love check-in, this part of the day's
 * "getting closer" check-in, how I'm feeling, and the question of the day (with a partner).
 */
export function mustDos(input: {
  me: string
  hasPartner: boolean
  today: ISODate
  closer: { day: ISODate; slot: Window }
  taps: Item<LoveTapData>[]
  checks: Item<DailyCheckData>[]
  moods: Item<MoodData>[]
  answers: Item<AnswerData>[]
}): MustDo[] {
  const { me, today } = input
  const list: MustDo[] = [{ id: 'love', done: input.taps.some((t) => t.owner === me && t.data.day === today) }]
  if (input.hasPartner) list.push({ id: 'closer', done: checkedIn(input.checks, me, input.closer.day, input.closer.slot) })
  list.push({ id: 'mood', done: input.moods.some((m) => m.owner === me && todayISO(new Date(m.createdAt)) === today) })
  if (input.hasPartner) list.push({ id: 'question', done: !!answersFor(input.answers, today, me) })
  return list
}
