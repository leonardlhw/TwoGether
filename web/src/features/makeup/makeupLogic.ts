import type { Item } from '../../lib/types'

/** One make-up talk: opened by one of us after a fight, closed when we've both made up. */
export interface MakeupData {
  topic: string
  /** Who feels what: member id -> feelings. */
  feelings: Record<string, string[]>
  /** Who needs what: member id -> needs. */
  needs: Record<string, string[]>
  status: 'open' | 'resolved'
  /** Members who pressed "Ready to make up". */
  ready: string[]
  /** A breather: no messages until then (ISO), or null. */
  pauseUntil: string | null
  /** What we agreed, written when we make up. */
  agreement: string
  resolvedAt: string | null
  /** A day later, each of us: are we okay now? member id -> answer. */
  checkIn?: Record<string, 'good' | 'still'>
}

const HOUR = 3_600_000

/** The talk we made up in 20 hours to 7 days ago that I haven't checked in on yet. */
export function followUpDue(talks: Item<MakeupData>[] | null, me: string, now = Date.now()): Item<MakeupData> | null {
  const done = [...(talks ?? [])].filter((x) => x.data.status === 'resolved' && x.data.resolvedAt).sort((a, b) => b.data.resolvedAt!.localeCompare(a.data.resolvedAt!))[0]
  if (!done || done.data.checkIn?.[me]) return null
  const age = now - new Date(done.data.resolvedAt!).getTime()
  return age >= 20 * HOUR && age <= 7 * 24 * HOUR ? done : null
}

/** What we agreed after each talk, newest first: the things we've learned together. */
export function learnings(talks: Item<MakeupData>[] | null): { text: string; at: string; topic: string }[] {
  return [...(talks ?? [])]
    .filter((x) => x.data.status === 'resolved' && x.data.agreement.trim())
    .map((x) => ({ text: x.data.agreement.trim(), at: x.data.resolvedAt ?? x.createdAt, topic: x.data.topic }))
    .sort((a, b) => b.at.localeCompare(a.at))
}

/** A message inside a make-up talk (kept apart from the everyday chat). */
export interface MakeupMsgData {
  talkId: string
  text: string
  style: 'msg' | 'feel' | 'need' | 'sorry'
}

export const FEELINGS = ['Hurt', 'Angry', 'Sad', 'Ignored', 'Worried', 'Tired', 'Confused', 'Disappointed', 'Lonely', 'Embarrassed']
export const NEEDS = ['A hug', 'To be heard', 'Some space', 'An apology', 'A plan', 'Time together', 'Reassurance']
export const PEACE = ['🤗 I’m sorry', '🫶 Can we talk?', '💋 Kiss?', '🧊 I need a little time', '🍫 A treat for you']
export const RULES = ['We’re on the same team', 'Say “I feel…”, not “you always…”', 'Listen first, then reply', 'No yelling, no name-calling', 'Take a break if it gets too hot']
export const PROMPTS: { label: string; text: string; style: MakeupMsgData['style'] }[] = [
  { label: 'I feel…', text: 'I feel … when … because …', style: 'feel' },
  { label: 'What I need…', text: 'What I need is …', style: 'need' },
  { label: 'I’m sorry…', text: 'I’m sorry for …', style: 'sorry' },
  { label: 'I understand…', text: 'I understand that you …', style: 'msg' },
]

export const BREATHER_MS = 20 * 60_000

export function openTalk(talks: Item<MakeupData>[] | null): Item<MakeupData> | null {
  return [...(talks ?? [])].reverse().find((t) => t.data.status === 'open') ?? null
}

/**
 * A gentle nudge, never a block: shouting (mostly capitals) or blaming words.
 * Returns which hint to show, or null when the message reads calm.
 */
export function toneHint(text: string): 'caps' | 'blame' | null {
  const letters = text.replace(/[^A-Za-z]/g, '')
  if (letters.length >= 8 && letters === letters.toUpperCase()) return 'caps'
  if (/\byou (always|never)\b|\b(stupid|idiot|shut up|hate you|whatever)\b|你总是|你从来|闭嘴|随便你/i.test(text)) return 'blame'
  return null
}

export function bothReady(talk: MakeupData, members: string[]): boolean {
  return members.length > 0 && members.every((m) => talk.ready.includes(m))
}
