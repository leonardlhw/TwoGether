import { todayISO } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { SETTLE_UP, type ExpenseData } from '../../lib/money'
import type { ISODate, Item, MoodData } from '../../lib/types'
import type { PoopData, WaterData } from '../body/bodyLogic'
import type { ChoreDoneData } from '../chores/choresLogic'
import type { MealLogData } from '../meals/mealLogic'
import { SLOTS } from '../meals/mealLogic'
import type { MemoryData } from '../memories/MemoriesScreen'
import type { MomentData } from '../moments/momentsLogic'
import type { TodoData } from '../plan/todoLogic'
import type { Tab } from '../Shell'
import type { SleepData } from '../sleep/sleepLogic'
import type { StatusData } from '../status/statusLogic'

/** One thing someone did today, for the timeline. */
export interface TimelineEvent {
  key: string
  /** ISO time it happened. */
  at: string
  who: string
  emoji: string
  text: string
  tab: Tab
}

export interface TimelineInput {
  meals: Item<MealLogData>[]
  poops: Item<PoopData>[]
  water: Item<WaterData>[]
  sleeps: Item<SleepData>[]
  moods: Item<MoodData>[]
  statuses: Item<StatusData>[]
  moments: Item<MomentData>[]
  todos: Item<TodoData>[]
  choreDones: Item<ChoreDoneData>[]
  expenses: Item<ExpenseData>[]
  memories: Item<MemoryData>[]
  checkins: Item<{ type: string }>[]
  loveTaps: Item<{ day: ISODate }>[]
  /** Daily water target per person, in ml. */
  waterGoal: (member: string) => number
  money: (cents: number) => string
}

const MOOD_FACE = ['', '😣', '😕', '😐', '🙂', '😄']
const MOOD_WORD = ['', 'Rough', 'Low', 'Okay', 'Good', 'Great']

function minutes(from: string, to: string) {
  return Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000))
}

function duration(mins: number) {
  return mins >= 60 ? t('{h} h {m} min', { h: Math.floor(mins / 60), m: mins % 60 }) : t('{n} min', { n: mins })
}

/** Everything each of us did on `day`, oldest first. Shared things ("both") count for both of us. */
export function timeline(input: TimelineInput, members: string[], day: ISODate): TimelineEvent[] {
  const on = (iso: string | null | undefined) => !!iso && todayISO(new Date(iso)) === day
  const events: TimelineEvent[] = []
  const add = (e: TimelineEvent) => members.includes(e.who) && events.push(e)

  for (const m of input.meals) {
    if (m.data.date !== day) continue
    const slot = SLOTS.find((s) => s.id === m.data.slot) ?? SLOTS[4]
    const text = `${t(slot.label)}: ${m.data.text}${m.data.place ? ` · 📍 ${m.data.place}` : ''}${m.data.who === 'both' ? ' · 💕' : ''}`
    const whoAte = m.data.who === 'both' ? members : [m.data.who]
    whoAte.forEach((w) => add({ key: `meal-${m.id}-${w}`, at: m.createdAt, who: w, emoji: slot.emoji, text, tab: 'food' }))
  }
  for (const p of input.poops) {
    if (!on(p.data.startAt)) continue
    add(
      p.data.endAt
        ? { key: `poop-${p.id}`, at: p.data.endAt, who: p.owner, emoji: '💩', text: t('Pooped ({time})', { time: duration(minutes(p.data.startAt, p.data.endAt)) }), tab: 'body' }
        : { key: `poop-${p.id}`, at: p.data.startAt, who: p.owner, emoji: '🚽', text: t('In the toilet…'), tab: 'body' },
    )
  }
  // Water: each drink, with the running total, and a 🎉 when the day's goal is reached.
  const drinks = input.water.filter((w) => on(w.createdAt)).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const totals = new Map<string, number>()
  for (const w of drinks) {
    const before = totals.get(w.owner) ?? 0
    const after = before + w.data.ml
    totals.set(w.owner, after)
    const goal = input.waterGoal(w.owner)
    const reached = before < goal && after >= goal
    add({
      key: `water-${w.id}`,
      at: w.createdAt,
      who: w.owner,
      emoji: reached ? '🎉' : '💧',
      text: reached ? t('Water goal reached! {total} L', { total: (after / 1000).toFixed(1) }) : t('Drank {ml} ml ({total} L today)', { ml: w.data.ml, total: (after / 1000).toFixed(1) }),
      tab: 'body',
    })
  }
  for (const s of input.sleeps) {
    if (on(s.data.start)) add({ key: `bed-${s.id}`, at: s.data.start, who: s.owner, emoji: '🌙', text: t('Went to sleep'), tab: 'sleep' })
    if (s.data.end && on(s.data.end)) {
      add({ key: `wake-${s.id}`, at: s.data.end, who: s.owner, emoji: '☀️', text: t('Woke up (slept {time})', { time: duration(minutes(s.data.start, s.data.end)) }), tab: 'sleep' })
    }
  }
  for (const m of input.moods) {
    if (!on(m.createdAt)) continue
    const level = Math.min(5, Math.max(1, m.data.level))
    add({ key: `mood-${m.id}`, at: m.createdAt, who: m.owner, emoji: MOOD_FACE[level], text: `${t('Feeling {mood}', { mood: t(MOOD_WORD[level]) })}${m.data.note ? ` · ${m.data.note}` : ''}`, tab: 'us' })
  }
  for (const s of input.statuses) {
    if (!on(s.createdAt)) continue
    add(
      s.data.text
        ? { key: `status-${s.id}`, at: s.createdAt, who: s.owner, emoji: s.data.emoji || '🙊', text: t('Busy: {what}', { what: t(s.data.text) }), tab: 'us' }
        : { key: `status-${s.id}`, at: s.createdAt, who: s.owner, emoji: '🙌', text: t('Free again'), tab: 'us' },
    )
  }
  for (const m of input.moments) {
    if (on(m.createdAt)) add({ key: `moment-${m.id}`, at: m.createdAt, who: m.owner, emoji: '📸', text: m.data.caption || m.data.text ? t('Shared a moment: {text}', { text: m.data.caption || m.data.text }) : t('Shared a moment'), tab: 'moments' })
  }
  for (const x of input.todos) {
    if (on(x.createdAt)) add({ key: `todo-${x.id}`, at: x.createdAt, who: x.owner, emoji: '📝', text: t('Added a to-do: {text}', { text: x.data.text }), tab: 'plan' })
    // Who ticked it off isn't stored; the person it's for (or whoever added a shared one) gets the credit.
    if (x.data.repeat && x.data.lastDoneAt && on(x.data.lastDoneAt)) {
      const who = x.data.assignee && x.data.assignee !== 'both' ? x.data.assignee : x.owner
      add({ key: `redo-${x.id}`, at: x.data.lastDoneAt, who, emoji: '✅', text: t('Finished: {text}', { text: x.data.text }), tab: 'plan' })
    }
    if (x.data.done && on(x.updatedAt) && x.updatedAt !== x.createdAt) {
      const who = x.data.assignee && x.data.assignee !== 'both' ? x.data.assignee : x.owner
      add({ key: `done-${x.id}`, at: x.updatedAt, who, emoji: '✅', text: t('Finished: {text}', { text: x.data.text }), tab: 'plan' })
    }
  }
  for (const c of input.choreDones) {
    if (on(c.createdAt)) add({ key: `chore-${c.id}`, at: c.createdAt, who: c.owner, emoji: '🧽', text: t('Did a chore: {chore} (+{n})', { chore: c.data.title, n: c.data.points }), tab: 'chores' })
  }
  for (const e of input.expenses) {
    if (!on(e.createdAt) || e.data.split === 'personal' || e.data.category === SETTLE_UP) continue
    add({ key: `spend-${e.id}`, at: e.createdAt, who: e.owner, emoji: '💸', text: t('Spent {amount} · {what}', { amount: input.money(e.data.amount), what: e.data.note || t(e.data.category) }), tab: 'money' })
  }
  for (const m of input.memories) {
    if (on(m.createdAt) && !m.data.recap) add({ key: `memory-${m.id}`, at: m.createdAt, who: m.owner, emoji: '📸', text: t('Added a memory: {title}', { title: m.data.title }), tab: 'memories' })
  }
  for (const c of input.checkins) {
    if (!on(c.createdAt)) continue
    const look: Record<string, [string, string]> = { home: ['🏠', 'Home safe'], leaving: ['🚗', 'On the way'], arrived: ['📍', 'Arrived'], location: ['📍', 'Shared location'] }
    const [emoji, text] = look[c.data.type] ?? ['📍', 'Checked in']
    add({ key: `checkin-${c.id}`, at: c.createdAt, who: c.owner, emoji, text: t(text), tab: 'us' })
  }
  for (const l of input.loveTaps) {
    if (on(l.createdAt)) add({ key: `love-${l.id}`, at: l.createdAt, who: l.owner, emoji: '❤️', text: t('Sent love'), tab: 'us' })
  }
  return events.sort((a, b) => a.at.localeCompare(b.at))
}

export const TIMELINE_WORDS = ['Rough', 'Low', 'Okay', 'Good', 'Great', 'Home safe', 'On the way', 'Arrived', 'Shared location', 'Checked in']

/** What someone did in the last `hours` hours (across midnight too), newest first. */
export function justNow(input: TimelineInput, member: string, now: number, hours = 3): TimelineEvent[] {
  const since = now - hours * 3_600_000
  const days = [...new Set([todayISO(new Date(since)), todayISO(new Date(now))])]
  return days
    .flatMap((d) => timeline(input, [member], d))
    .filter((e) => {
      const at = new Date(e.at).getTime()
      return at >= since && at <= now + 60_000
    })
    .sort((a, b) => b.at.localeCompare(a.at))
}

/** One day in numbers, for the report: meals, water, sleep, chores, spending, mood. */
export interface DaySummary {
  meals: number
  waterMl: number
  /** Minutes slept in the sleep that ended this day. */
  sleptMin: number
  chores: number
  points: number
  spent: number
  /** Average mood 1–5, or 0 if none. */
  mood: number
  things: number
}

export function daySummary(input: TimelineInput, member: string, day: ISODate): DaySummary {
  const on = (iso: string | null | undefined) => !!iso && todayISO(new Date(iso)) === day
  const meals = input.meals.filter((m) => m.data.date === day && (m.data.who === member || m.data.who === 'both')).length
  const waterMl = input.water.filter((w) => w.owner === member && on(w.createdAt)).reduce((s, w) => s + w.data.ml, 0)
  const sleptMin = input.sleeps.filter((s) => s.owner === member && s.data.end && on(s.data.end)).reduce((s, x) => s + minutes(x.data.start, x.data.end!), 0)
  const choreDones = input.choreDones.filter((c) => c.owner === member && on(c.createdAt))
  const spent = input.expenses
    .filter((e) => (e.data.paidBy || e.owner) === member && e.data.date === day && e.data.category !== SETTLE_UP)
    .reduce((s, e) => s + e.data.amount, 0)
  const moods = input.moods.filter((m) => m.owner === member && on(m.createdAt))
  const mood = moods.length ? moods.reduce((s, m) => s + m.data.level, 0) / moods.length : 0
  return {
    meals,
    waterMl,
    sleptMin,
    chores: choreDones.length,
    points: choreDones.reduce((s, c) => s + (c.data.points || 0), 0),
    spent,
    mood,
    things: timeline(input, [member], day).length,
  }
}

export { duration as durationText, MOOD_FACE }
