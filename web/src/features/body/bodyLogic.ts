import { todayISO } from '../../lib/dates'
import type { Item } from '../../lib/types'

/** One drink, logged by the person who drank it. */
export interface WaterData {
  ml: number
}

/** One toilet visit. `endAt` is null while the timer is still running. */
export interface PoopData {
  startAt: string
  endAt: string | null
  /** Added or corrected afterwards (forgot to time it): no "just pooped" news. */
  late?: boolean
  /** What it was like (picked after Done, or when editing). */
  type?: PoopType
  feel?: PoopFeel
}

export type PoopType = 'hard' | 'normal' | 'soft' | 'watery'
export type PoopFeel = 'good' | 'ok' | 'pain'
export const POOP_TYPES: { value: PoopType; emoji: string; label: string }[] = [
  { value: 'hard', emoji: '🪨', label: 'Hard' },
  { value: 'normal', emoji: '👌', label: 'Normal' },
  { value: 'soft', emoji: '🍦', label: 'Soft' },
  { value: 'watery', emoji: '💦', label: 'Watery' },
]
export const POOP_FEELS: { value: PoopFeel; emoji: string; label: string }[] = [
  { value: 'good', emoji: '😌', label: 'Felt good' },
  { value: 'ok', emoji: '😐', label: 'Okay' },
  { value: 'pain', emoji: '😣', label: 'Painful' },
]

/** Each person's own daily targets (one "body_goal" item per person). */
export interface BodyGoalData {
  waterMl: number
  glassMl: number
  poops: number
  /** Hours of sleep I aim for each night. */
  sleepHours?: number
  /** 'HH:MM': a "time for bed" reminder then (unless I've already said good night). */
  bedtime?: string | null
  /** What the + on Us adds when I tap water (ml); my glass if not set. */
  quickMl?: number
}

/** A sip of water. */
export const SIP_ML = 50

/** What the + on Us adds for water: my choice, or my glass. */
export function quickWaterMl(g: BodyGoalData): number {
  return g.quickMl && g.quickMl > 0 ? g.quickMl : g.glassMl
}

export const DEFAULT_GOAL: BodyGoalData = { waterMl: 2000, glassMl: 250, poops: 1 }

export function goalOf(goals: Item<BodyGoalData>[] | null, member: string): BodyGoalData {
  return { ...DEFAULT_GOAL, ...goals?.find((g) => g.owner === member)?.data }
}

const onDay = (iso: string, day: string) => todayISO(new Date(iso)) === day

export function waterOn(water: Item<WaterData>[], member: string, day: string): number {
  return water.filter((w) => w.owner === member && onDay(w.createdAt, day)).reduce((sum, w) => sum + w.data.ml, 0)
}

export function poopsOn(poops: Item<PoopData>[], member: string, day: string): Item<PoopData>[] {
  return poops.filter((p) => p.owner === member && p.data.endAt && onDay(p.data.startAt, day))
}

/** The visit whose timer is still running, if any. Forgotten timers (over 2 hours) don't count. */
export function runningPoop(poops: Item<PoopData>[], member: string, now: Date = new Date()): Item<PoopData> | null {
  return (
    poops.find((p) => p.owner === member && !p.data.endAt && now.getTime() - new Date(p.data.startAt).getTime() < 2 * 3_600_000) ?? null
  )
}

/** A timer I started and forgot to stop (running over 2 hours): it needs fixing. */
export function forgottenPoop(poops: Item<PoopData>[], member: string, now: Date = new Date()): Item<PoopData> | null {
  return poops.find((p) => p.owner === member && !p.data.endAt && now.getTime() - new Date(p.data.startAt).getTime() >= 2 * 3_600_000) ?? null
}

/** A visit from a day, a start time ('HH:MM', local) and how many minutes it took. */
export function poopAt(day: string, time: string, minutes: number): PoopData {
  const start = new Date(`${day}T${time}:00`)
  const end = new Date(start.getTime() + Math.max(1, Math.round(minutes)) * 60_000)
  return { startAt: start.toISOString(), endAt: end.toISOString(), late: true }
}

export function poopSeconds(p: PoopData, now: Date = new Date()): number {
  return Math.max(0, Math.round(((p.endAt ? new Date(p.endAt) : now).getTime() - new Date(p.startAt).getTime()) / 1000))
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/** The last `days` days, oldest first, with my totals for each. */
export function week(water: Item<WaterData>[], poops: Item<PoopData>[], member: string, today: Date = new Date(), days = 7) {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(today)
    d.setDate(d.getDate() - (days - 1 - i))
    const day = todayISO(d)
    return { day, water: waterOn(water, member, day), poops: poopsOn(poops, member, day).length }
  })
}

/** Ready-made "drink water" reminders for my partner. {name}, {a} and {b} (litres so far / target) are filled in. */
export const WATER_MESSAGES = [
  '💧 {name}, time to drink some water! You’re at {a} / {b} L today. Stay hydrated for me 💕',
  '🥤 Drink some water, baby! I’m watching 👀',
  '💧 Water break! One glass for me? 🥺',
  '🌊 Hydration check! {a} / {b} L so far. Keep going 💪',
  '💦 Your skin will thank you. Drink water now 😘',
  '🐳 Be a happy fish, {name}, go drink some water!',
]

/** Fills in a reminder: my own messages can use {name}, {a} and {b} too. */
export function fillWaterMessage(template: string, values: { name: string; a: string; b: string }): string {
  return template.replace(/\{(name|a|b)\}/g, (_, k: 'name' | 'a' | 'b') => values[k])
}

/** Days in a row (up to today, or yesterday if today isn't done yet) I drank my water goal. */
export function waterStreak(water: Item<WaterData>[], member: string, goalMl: number, today: string): number {
  const byDay = new Map<string, number>()
  for (const w of water) if (w.owner === member) byDay.set(todayISO(new Date(w.createdAt)), (byDay.get(todayISO(new Date(w.createdAt))) ?? 0) + w.data.ml)
  const hit = (day: string) => (byDay.get(day) ?? 0) >= goalMl
  const back = (day: string) => {
    const d = new Date(`${day}T12:00:00`)
    d.setDate(d.getDate() - 1)
    return todayISO(d)
  }
  let day = hit(today) ? today : back(today)
  let n = 0
  while (hit(day)) {
    n++
    day = back(day)
  }
  return n
}
