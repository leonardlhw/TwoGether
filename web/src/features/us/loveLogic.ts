import type { ISODate, Item } from '../../lib/types'

/** One "I love you today" tap: one per person per day (their own calendar day). */
export interface LoveTapData {
  day: ISODate
}

export interface LoveState {
  /** Days on which at least one of us checked in with love. Never goes down; missed days just don't add. */
  loveDays: number
  meToday: boolean
  partnerToday: boolean
  /** Days I checked in, for "you've shown up N times". */
  mine: number
}

export function loveState(taps: Item<LoveTapData>[], me: string, partner: string | undefined, today: ISODate): LoveState {
  const days = new Set(taps.map((t) => t.data.day))
  return {
    loveDays: days.size,
    meToday: taps.some((t) => t.owner === me && t.data.day === today),
    partnerToday: !!partner && taps.some((t) => t.owner === partner && t.data.day === today),
    mine: new Set(taps.filter((t) => t.owner === me).map((t) => t.data.day)).size,
  }
}

/** A kind word for today, the same all day (changes each day). */
export function affirmationFor(day: ISODate, list: string[]): string {
  let h = 0
  for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return list[h % list.length]
}

export const AFFIRMATIONS = [
  'You are loved, today and every day 💕',
  'Whatever today brings, we face it together 🤝',
  'You’re doing better than you think 🌱',
  'Proud of you, always ✨',
  'Take a deep breath. You’ve got this 💪',
  'Sending you the biggest hug 🤗',
  'You make my world softer 🌸',
  'Rest is allowed. You don’t have to be perfect 🌙',
  'Thank you for choosing us 💞',
  'Small steps still count 🐾',
]
