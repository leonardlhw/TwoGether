import { daysBetween, todayISO } from '../../lib/dates'
import { SETTLE_UP, type ExpenseData } from '../../lib/money'
import type { ISODate, Item, MoodData } from '../../lib/types'
import type { PoopData, WaterData } from '../body/bodyLogic'
import type { BucketData } from '../bucket/BucketScreen'
import type { ChatData } from '../chat/ChatScreen'
import type { ChoreDoneData } from '../chores/choresLogic'
import type { MealData } from '../food/FoodScreen'
import type { MealLogData } from '../meals/mealLogic'
import type { MemoryData } from '../memories/MemoriesScreen'
import type { MomentData } from '../moments/momentsLogic'
import type { TodoData } from '../plan/todoLogic'
import type { SleepData } from '../sleep/sleepLogic'
import type { TripData } from '../trips/tripLogic'
import type { LoveTapData } from '../us/loveLogic'

/** 'YYYY-MM' of the month before the one `today` is in. */
export function previousMonth(today: ISODate): string {
  const [y, m] = today.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + by, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export function lastDayOf(month: string): ISODate {
  const [y, m] = month.split('-').map(Number)
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`
}

export interface MonthInput {
  members: string[]
  startDate: ISODate | null
  chat: Item<ChatData>[]
  moments: Item<MomentData>[]
  memories: Item<MemoryData>[]
  meals: Item<MealLogData>[]
  wheelMeals: Item<MealData>[]
  expenses: Item<ExpenseData>[]
  todos: Item<TodoData>[]
  bucket: Item<BucketData>[]
  trips: Item<TripData>[]
  choreDones: Item<ChoreDoneData>[]
  water: Item<WaterData>[]
  poops: Item<PoopData>[]
  sleeps: Item<SleepData>[]
  moods: Item<MoodData>[]
  loveTaps: Item<LoveTapData>[]
}

export interface PersonMonth {
  messages: number
  waterLitres: number
  poops: number
  /** Average hours a night, or null if no nights tracked. */
  sleepHours: number | null
  chorePoints: number
  mood: number | null
}

export interface MonthRecap {
  month: string
  daysTogether: number | null
  loveDays: number
  messages: number
  voiceNotes: number
  photosShared: number
  topEmojis: string[]
  moments: number
  meals: { logged: number; together: number; topDishes: { text: string; count: number }[]; topPlaces: { text: string; count: number }[]; loved: string[] }
  spent: number
  topCategory: { category: string; amount: number } | null
  todosDone: number
  memories: { id: string; title: string; date: ISODate }[]
  bucketDone: { title: string; emoji: string }[]
  trips: { name: string; emoji: string }[]
  people: Record<string, PersonMonth>
  /** Up to 12 photos from the month, memories first, then meals, moments and chat. */
  photos: string[]
  /** Nothing at all happened (a month before we started, or the future). */
  empty: boolean
}

const inMonth = (month: string) => (iso: string | null | undefined) => !!iso && todayISO(new Date(iso)).startsWith(month)
const dayIn = (month: string) => (day: string | null | undefined) => !!day && day.startsWith(month)

function top(values: string[], limit: number): { text: string; count: number }[] {
  const counts = new Map<string, { text: string; count: number }>()
  for (const v of values) {
    const text = v.trim()
    const key = text.toLowerCase()
    if (!key) continue
    const hit = counts.get(key)
    if (hit) hit.count++
    else counts.set(key, { text, count: 1 })
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.text.localeCompare(b.text)).slice(0, limit)
}

const EMOJI = /\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*/gu

/** Everything we did, ate and shared in one month (`month` is 'YYYY-MM'). */
export function monthRecap(input: MonthInput, month: string, today: ISODate = todayISO()): MonthRecap {
  const created = inMonth(month)
  const day = dayIn(month)
  const end = lastDayOf(month)

  const chat = input.chat.filter((c) => !c.data.bot && !c.data.unsent && created(c.createdAt))
  const emojis: string[] = []
  for (const c of chat) {
    emojis.push(...(c.data.text?.match(EMOJI) ?? []))
    if (c.data.sticker?.startsWith('e:')) emojis.push(c.data.sticker.slice(2))
  }
  const meals = input.meals.filter((m) => day(m.data.date))
  const memories = input.memories.filter((m) => day(m.data.date) && !m.data.recap).sort((a, b) => a.data.date.localeCompare(b.data.date))
  const moments = input.moments.filter((m) => created(m.createdAt))
  const chatPhotos = chat.filter((c) => c.data.photoId && !c.data.viewOnce && !c.data.doodle && !c.data.moment)
  const expenses = input.expenses.filter((e) => e.data.split !== 'personal' && e.data.category !== SETTLE_UP && day(e.data.date))
  const byCategory = new Map<string, number>()
  for (const e of expenses) byCategory.set(e.data.category, (byCategory.get(e.data.category) ?? 0) + e.data.amount)
  const topCat = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0]

  const people: Record<string, PersonMonth> = {}
  for (const id of input.members) {
    const nights = input.sleeps.filter((s) => s.owner === id && s.data.end && created(s.data.end))
    const hours = nights.map((s) => (new Date(s.data.end!).getTime() - new Date(s.data.start).getTime()) / 3_600_000).filter((h) => h > 0 && h < 16)
    const moods = input.moods.filter((m) => m.owner === id && created(m.createdAt)).map((m) => m.data.level)
    people[id] = {
      messages: chat.filter((c) => c.owner === id).length,
      waterLitres: input.water.filter((w) => w.owner === id && created(w.createdAt)).reduce((a, w) => a + w.data.ml, 0) / 1000,
      poops: input.poops.filter((p) => p.owner === id && p.data.endAt && created(p.data.startAt)).length,
      sleepHours: hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : null,
      chorePoints: input.choreDones.filter((c) => c.owner === id && created(c.createdAt)).reduce((a, c) => a + c.data.points, 0),
      mood: moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null,
    }
  }

  const photos = [
    ...memories.flatMap((m) => m.data.photoIds),
    ...meals.map((m) => m.data.photoId).filter((x): x is string => !!x),
    ...moments.map((m) => m.data.photoId).filter((x): x is string => !!x),
    ...chatPhotos.map((c) => c.data.photoId!),
  ]
  const placesEaten = [...meals.map((m) => m.data.place), ...input.wheelMeals.filter((m) => day(m.data.date)).map((m) => m.data.name)]

  const recap: MonthRecap = {
    month,
    // Counted to the month's last day, or to today while the month is still going.
    daysTogether: input.startDate && input.startDate <= end ? daysBetween(input.startDate, today < end ? today : end) : null,
    loveDays: new Set(input.loveTaps.filter((l) => day(l.data.day)).map((l) => l.data.day)).size,
    messages: chat.length,
    voiceNotes: chat.filter((c) => c.data.audioId).length,
    photosShared: chatPhotos.length + moments.filter((m) => m.data.photoId).length + meals.filter((m) => m.data.photoId).length,
    topEmojis: top(emojis, 3).map((e) => e.text),
    moments: moments.length,
    meals: {
      logged: meals.length,
      together: meals.filter((m) => m.data.who === 'both').length,
      topDishes: top(meals.map((m) => m.data.text), 3),
      topPlaces: top(placesEaten, 3),
      loved: [...new Set(meals.filter((m) => m.data.rating === 3).map((m) => m.data.text))].slice(0, 5),
    },
    spent: expenses.reduce((a, e) => a + e.data.amount, 0),
    topCategory: topCat ? { category: topCat[0], amount: topCat[1] } : null,
    todosDone: input.todos.filter((x) => x.data.done && created(x.updatedAt)).length,
    memories: memories.map((m) => ({ id: m.id, title: m.data.title, date: m.data.date })),
    bucketDone: input.bucket.filter((b) => b.data.done && day(b.data.doneOn)).map((b) => ({ title: b.data.title, emoji: b.data.emoji })),
    trips: input.trips.filter((x) => x.data.start <= end && x.data.end >= `${month}-01`).map((x) => ({ name: x.data.name, emoji: x.data.emoji })),
    people,
    photos: [...new Set(photos)].slice(0, 12),
    empty: false,
  }
  recap.empty =
    recap.messages + recap.moments + recap.meals.logged + recap.memories.length + expenses.length + recap.todosDone + recap.loveDays + recap.trips.length + recap.bucketDone.length === 0
  return recap
}

/** A few warm lines for the memory we save, e.g. "1,019 days together · 320 messages · 42 meals". */
export function summaryLines(r: MonthRecap, money: (cents: number) => string, t: (s: string, v?: Record<string, string | number>) => string): string[] {
  const lines: string[] = []
  if (r.daysTogether) lines.push(t('💕 {n} days together', { n: r.daysTogether.toLocaleString() }))
  if (r.messages) lines.push(t('💬 {n} messages to each other', { n: r.messages.toLocaleString() }))
  if (r.meals.logged) lines.push(t('🍽️ {n} meals logged, {m} together', { n: r.meals.logged, m: r.meals.together }))
  if (r.meals.topDishes.length) lines.push(t('😋 Our favourite food: {list}', { list: r.meals.topDishes.map((d) => d.text).join(', ') }))
  if (r.memories.length) lines.push(t('📸 Memories: {list}', { list: r.memories.map((m) => m.title).join(', ') }))
  if (r.trips.length) lines.push(t('✈️ Trips: {list}', { list: r.trips.map((x) => x.name).join(', ') }))
  if (r.bucketDone.length) lines.push(t('🪣 Ticked off: {list}', { list: r.bucketDone.map((b) => b.title).join(', ') }))
  if (r.spent) lines.push(t('💸 We spent {amount} together', { amount: money(r.spent) }))
  if (r.loveDays) lines.push(t('❤️ {n} love check-in days', { n: r.loveDays }))
  return lines
}
