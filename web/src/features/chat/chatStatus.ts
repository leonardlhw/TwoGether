import { api } from '../../lib/api'
import type { Item } from '../../lib/types'

/**
 * WhatsApp-style ticks. Each of us has one "chat_status" item recording up to when our phone has
 * received (delivered) and opened (read) the chat. A message of mine shows:
 *   ✓ sent · ✓✓ delivered (partner's app has it) · blue ✓✓ read (partner opened the chat)
 */
export interface ChatStatusData {
  deliveredAt: string
  readAt: string
}

export type Tick = 'sent' | 'delivered' | 'read'

export function statusOf(items: Item<ChatStatusData>[] | null, member: string | undefined): Item<ChatStatusData> | undefined {
  return member ? items?.find((i) => i.owner === member) : undefined
}

export function tickFor(createdAt: string, partner: Item<ChatStatusData> | undefined): Tick {
  if (partner && partner.data.readAt >= createdAt) return 'read'
  if (partner && partner.data.deliveredAt >= createdAt) return 'delivered'
  return 'sent'
}

/** Moves my delivered/read marks forward to `at` (never back). Does nothing if already there. */
export async function markChat(mine: Item<ChatStatusData> | undefined, at: string, read: boolean): Promise<boolean> {
  const current = mine?.data ?? { deliveredAt: '', readAt: '' }
  const next: ChatStatusData = {
    deliveredAt: current.deliveredAt >= at ? current.deliveredAt : at,
    readAt: read && current.readAt < at ? at : current.readAt,
  }
  if (next.deliveredAt === current.deliveredAt && next.readAt === current.readAt) return false
  if (mine) await api.updateItem(mine.id, next)
  else await api.addItem('chat_status', next)
  return true
}
