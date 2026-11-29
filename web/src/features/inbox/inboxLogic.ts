import type { Item } from '../../lib/types'

/** Everything my partner did that the 🔔 list shows (newest first, a week back). */
export const INBOX_KINDS = ['chat', 'nudge', 'love_tap', 'chore_done', 'checkin', 'moment', 'makeup', 'meal_log', 'memory', 'status', 'todo', 'expense', 'poop', 'answer', 'sleep'] as const

export const INBOX_DAYS = 7

export interface InboxSource {
  kind: string
  item: Item<Record<string, unknown>>
  /** When it happened (a finished poop counts from when it ended). */
  at: string
}

/** My partner's items from the last week, newest first (mine, bots and items not meant for me left out). */
export function inboxItems(sources: { kind: string; items: Item<Record<string, unknown>>[] }[], me: string, now = Date.now()): InboxSource[] {
  const since = new Date(now - INBOX_DAYS * 86_400_000).toISOString()
  const out: InboxSource[] = []
  for (const { kind, items } of sources) {
    for (const item of items) {
      if (item.owner === me || item.data.bot || item.data.unsent) continue
      if (kind === 'nudge' && item.data.to !== me) continue
      const at = kind === 'poop' && typeof item.data.endAt === 'string' ? item.data.endAt : item.createdAt
      if (at < since) continue
      out.push({ kind, item, at })
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at))
}

export function unreadCount(list: InboxSource[], seenAt: string | null | undefined): number {
  return list.filter((x) => !seenAt || x.at > seenAt).length
}
