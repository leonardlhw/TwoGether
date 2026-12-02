import { todayISO } from '../../lib/dates'
import type { ISODate, Item } from '../../lib/types'
import type { WaterData } from '../body/bodyLogic'
import type { BucketData } from '../bucket/BucketScreen'
import type { ChatData } from '../chat/ChatScreen'
import type { ChoreDoneData } from '../chores/choresLogic'
import type { SwipeData } from '../match/matchLogic'
import type { MealLogData } from '../meals/mealLogic'
import type { MemoryData } from '../memories/MemoriesScreen'
import type { TodoData } from '../plan/todoLogic'
import type { AnswerData } from '../question/questionLogic'
import type { SleepData } from '../sleep/sleepLogic'
import { caringCount, type CareAskData, type CareData } from '../body/careLogic'

const addDays = (day: ISODate, n: number) => {
  const d = new Date(`${day}T12:00:00`)
  d.setDate(d.getDate() + n)
  return todayISO(d)
}

/**
 * Days in a row up to today. A streak isn't broken until today is over: if today has nothing yet
 * but yesterday did, it still counts from yesterday.
 */
export function streak(days: Set<ISODate>, today: ISODate): number {
  let day = days.has(today) ? today : addDays(today, -1)
  let n = 0
  while (days.has(day)) {
    n++
    day = addDays(day, -1)
  }
  return n
}

/** The longest run of days in a row, ever. */
export function bestStreak(days: Set<ISODate>): number {
  let best = 0
  for (const d of days) {
    if (days.has(addDays(d, -1))) continue // not the start of a run
    let n = 0
    let x = d
    while (days.has(x)) {
      n++
      x = addDays(x, 1)
    }
    best = Math.max(best, n)
  }
  return best
}

export interface BadgeInput {
  me: string
  partner: string | undefined
  loveTaps: Item<{ day: ISODate }>[]
  water: Item<WaterData>[]
  waterGoal: number
  meals: Item<MealLogData>[]
  chat: Item<ChatData>[]
  answers: Item<AnswerData>[]
  swipes: Item<SwipeData>[]
  memories: Item<MemoryData>[]
  bucket: Item<BucketData>[]
  todos: Item<TodoData>[]
  choreDones: Item<ChoreDoneData>[]
  sleeps: Item<SleepData>[]
  moments: Item<{ photoId?: string | null }>[]
  makeups: Item<{ status: string }>[]
  trips: Item<{ end: ISODate }>[]
  letters: Item<{ to: string }>[]
  /** Period care: what I did for my partner, and her requests I finished. */
  care?: Item<CareData>[]
  careAsks?: Item<CareAskData>[]
}

const dayOf = (iso: string) => todayISO(new Date(iso))

/** The day sets each streak is counted from. */
export function streakDays(input: BadgeInput) {
  const { me, partner } = input
  const water = new Map<ISODate, number>()
  for (const w of input.water) if (w.owner === me) water.set(dayOf(w.createdAt), (water.get(dayOf(w.createdAt)) ?? 0) + w.data.ml)
  const chatBy = (who: string) => new Set(input.chat.filter((c) => c.owner === who && !c.data.bot).map((c) => dayOf(c.createdAt)))
  const mineChat = chatBy(me)
  const theirChat = partner ? chatBy(partner) : new Set<ISODate>()
  const answeredBy = (who: string) => new Set(input.answers.filter((a) => a.owner === who).map((a) => a.data.day))
  const myAnswers = answeredBy(me)
  const theirAnswers = partner ? answeredBy(partner) : new Set<ISODate>()
  return {
    love: new Set(input.loveTaps.filter((l) => l.owner === me).map((l) => l.data.day)),
    water: new Set([...water].filter(([, ml]) => ml >= input.waterGoal).map(([d]) => d)),
    meals: new Set(input.meals.filter((m) => m.data.who === me || m.data.who === 'both' || m.owner === me).map((m) => m.data.date)),
    chat: new Set([...mineChat].filter((d) => theirChat.has(d))),
    question: new Set([...myAnswers].filter((d) => theirAnswers.has(d))),
  }
}

export interface Badge {
  id: string
  emoji: string
  title: string
  /** What it's for, with {n} for the next goal. */
  how: string
  /** The same when the goal is 1 ("Write your first letter", not "Write 1 letters"). */
  howOne?: string
  tiers: number[]
  value: number
}

/** Every badge with how far along we are. Shared ones count for both of us. */
export function badges(input: BadgeInput, today: ISODate = todayISO()): Badge[] {
  const days = streakDays(input)
  const best = (s: Set<ISODate>) => Math.max(bestStreak(s), streak(s, today))
  const matched = new Set(
    input.swipes.filter((s) => s.owner === input.me && s.data.like).map((s) => s.data.key).filter((k) => input.swipes.some((o) => o.owner === input.partner && o.data.like && o.data.key === k)),
  ).size
  const goodNights = input.sleeps.filter((s) => s.owner === input.me && s.data.end && (new Date(s.data.end).getTime() - new Date(s.data.start).getTime()) / 3_600_000 >= 7).length
  return [
    { id: 'love', emoji: '❤️', title: 'Love streak', how: 'Love check-in {n} days in a row', tiers: [3, 7, 30, 100], value: best(days.love) },
    { id: 'chat', emoji: '💬', title: 'Always talking', how: 'Both chat {n} days in a row', tiers: [3, 7, 30, 100], value: best(days.chat) },
    { id: 'question', emoji: '🗨️', title: 'Deep talks', how: 'Both answer the daily question {n} days in a row', tiers: [3, 7, 30], value: best(days.question) },
    { id: 'water', emoji: '💧', title: 'Hydrated', how: 'Hit your water goal {n} days in a row', tiers: [3, 7, 30], value: best(days.water) },
    { id: 'meals', emoji: '🍽️', title: 'Food diary', how: 'Log meals {n} days in a row', tiers: [3, 7, 30], value: best(days.meals) },
    { id: 'match', emoji: '💞', title: 'Perfect match', how: 'Match on {n} date ideas', howOne: 'Match on your first date idea', tiers: [1, 5, 20], value: matched },
    { id: 'memories', emoji: '📸', title: 'Memory makers', how: 'Save {n} memories', tiers: [5, 20, 50], value: input.memories.filter((m) => !m.data.recap).length },
    { id: 'bucket', emoji: '🪣', title: 'Dream chasers', how: 'Tick off {n} bucket list dreams', howOne: 'Tick off your first bucket list dream', tiers: [1, 5, 10], value: input.bucket.filter((b) => b.data.done).length },
    { id: 'todos', emoji: '✅', title: 'Team players', how: 'Finish {n} to-dos', tiers: [10, 50, 200], value: input.todos.filter((x) => x.data.done || x.data.lastDoneAt).length },
    { id: 'chores', emoji: '🧽', title: 'Clean team', how: 'Do {n} chores', tiers: [10, 50, 200], value: input.choreDones.length },
    { id: 'sleep', emoji: '😴', title: 'Well rested', how: 'Sleep 7+ hours {n} nights', tiers: [7, 30, 100], value: goodNights },
    { id: 'moments', emoji: '🌅', title: 'Sharing moments', how: 'Share {n} moments', tiers: [10, 50, 200], value: input.moments.filter((m) => m.owner === input.me).length },
    { id: 'makeup', emoji: '🕊️', title: 'Peacemakers', how: 'Make up {n} times', howOne: 'Make up for the first time', tiers: [1, 5, 10], value: input.makeups.filter((m) => m.data.status === 'resolved').length },
    { id: 'trips', emoji: '✈️', title: 'Travel buddies', how: 'Go on {n} trips together', howOne: 'Go on your first trip together', tiers: [1, 3, 10], value: input.trips.filter((x) => x.data.end && x.data.end < today).length },
    { id: 'letters', emoji: '💌', title: 'Love letters', how: 'Write {n} letters', howOne: 'Write your first letter', tiers: [1, 5, 20], value: input.letters.filter((l) => l.owner === input.me).length },
    { id: 'care', emoji: '🦸', title: 'Caring partner', how: 'Take care of your partner {n} times on their period', tiers: [3, 10, 50], value: caringCount(input.care ?? [], input.careAsks ?? [], input.me) },
  ]
}

/** How many tiers are reached (0 = locked). */
export function level(b: Badge): number {
  return b.tiers.filter((t) => b.value >= t).length
}

/** The next goal, or null when every tier is done. */
export function nextTier(b: Badge): number | null {
  return b.tiers.find((t) => b.value < t) ?? null
}

/** What a badge asks for, for a goal of `n`. */
export function badgeHow(b: Badge, n: number): string {
  return n === 1 && b.howOne ? b.howOne : b.how
}
