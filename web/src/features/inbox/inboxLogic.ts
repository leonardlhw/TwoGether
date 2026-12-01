import type { Item } from '../../lib/types'

/** Everything my partner did that the 🔔 list shows (newest first, a week back). */
export const INBOX_KINDS = ['chat', 'nudge', 'love_tap', 'chore_done', 'checkin', 'moment', 'makeup', 'meal_log', 'memory', 'status', 'todo', 'expense', 'poop', 'answer', 'sleep'] as const

export const INBOX_DAYS = 7

/**
 * Is this news for me? A to-do only if it's for me or both of us (not one my partner wrote for
 * themselves), and a poop only when timed live (not one added afterwards).
 */
export function isForMe(kind: string, item: Item<Record<string, unknown>>, me: string): boolean {
  if (kind === 'nudge') return item.data.to === me
  if (kind === 'todo') return item.data.assignee === 'both' || item.data.assignee === me
  if (kind === 'poop') return !item.data.late
  return true
}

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
      // A letter I wrote that my partner opened (not ones counted from before the app kept track).
      if (kind === 'letter') {
        const at = item.data.openedAt
        if (item.owner === me && typeof at === 'string' && !item.data.openedEarlier && at >= since) out.push({ kind: 'letter_opened', item, at })
        continue
      }
      if (item.owner === me || item.data.bot || item.data.unsent) continue
      if (!isForMe(kind, item, me)) continue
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
