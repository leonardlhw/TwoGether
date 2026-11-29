import { daysBetween } from '../../lib/dates'
import type { ISODate, Item } from '../../lib/types'

/** My answer to the question of the day. My partner's stays hidden until I've answered too. */
export interface AnswerData {
  day: ISODate
  /** The question, in English (translated when shown). */
  question: string
  text: string
}

export const QUESTIONS = [
  'What made you smile today?',
  'What’s one thing I did recently that you loved?',
  'Where would you love to travel with me next?',
  'What’s your favourite memory of us?',
  'What song reminds you of us?',
  'What’s something new you want us to try together?',
  'What do you need more of from me this week?',
  'What was the best meal we’ve had together?',
  'If we had a free day tomorrow, how would you spend it?',
  'What’s a small thing I do that makes you feel loved?',
  'What are you looking forward to this month?',
  'What’s something you’re proud of lately?',
  'Which of our dates would you repeat?',
  'What’s one dream you haven’t told me much about?',
  'What’s your favourite thing about our home?',
  'How do you like to be comforted when you’re sad?',
  'What did you think of me when we first met?',
  'What’s a habit we should start together?',
  'What’s the funniest thing that happened to us?',
  'What’s one thing you want us to do before the year ends?',
  'Describe our relationship in three words.',
  'What’s your love language, and has it changed?',
  'What’s something that stressed you this week?',
  'If you could relive one day with me, which would it be?',
  'What snack should we always have at home?',
  'What movie should we watch next?',
  'What’s a skill you’d love us to learn together?',
  'When do you feel closest to me?',
  'What’s a tradition you’d like us to have?',
  'What’s one thing you’re grateful for today?',
]

/** Today's question: one a day, the same for both of us. */
export function questionFor(day: ISODate): string {
  const n = daysBetween('2026-01-01', day)
  return QUESTIONS[((n % QUESTIONS.length) + QUESTIONS.length) % QUESTIONS.length]
}

export function answersFor(answers: Item<AnswerData>[], day: ISODate, member: string): Item<AnswerData> | null {
  return answers.filter((a) => a.data.day === day && a.owner === member).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null
}

/** Days with at least one answer, newest first. */
export function answeredDays(answers: Item<AnswerData>[]): ISODate[] {
  return [...new Set(answers.map((a) => a.data.day))].sort().reverse()
}
