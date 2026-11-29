import { api } from '../../lib/api'
import { t } from '../../lib/i18n'
import type { Item } from '../../lib/types'

/**
 * Something that changed the chat (not a message): a new wallpaper, a pinned message…
 * Shown as a small centred note with the date and time, for both of us.
 */
export interface ChatEventData {
  type: 'wallpaper' | 'bubble' | 'pin' | 'unpin' | 'avatar'
  /** A wallpaper name (English), a message snippet, an action… */
  detail?: string
}

export function logChatEvent(data: ChatEventData) {
  return api.addItem<ChatEventData>('chat_event', data).catch(() => {})
}

/** "🎨 Sam changed the chat wallpaper to Night". */
export function describeEvent(e: Item<ChatEventData>, name: string, mine: boolean): { icon: string; text: string } {
  const d = e.data.detail ?? ''
  switch (e.data.type) {
    case 'wallpaper':
      return { icon: '🎨', text: mine ? t('You changed the chat wallpaper to {what}', { what: t(d) }) : t('{name} changed the chat wallpaper to {what}', { name, what: t(d) }) }
    case 'bubble':
      return { icon: '💬', text: mine ? t('You changed your bubble colour') : t('{name} changed their bubble colour', { name }) }
    case 'pin':
      return { icon: '📌', text: mine ? t('You pinned “{text}”', { text: d }) : t('{name} pinned “{text}”', { name, text: d }) }
    case 'unpin':
      return { icon: '📌', text: mine ? t('You unpinned “{text}”', { text: d }) : t('{name} unpinned “{text}”', { name, text: d }) }
    case 'avatar':
      return { icon: '🧑‍🎨', text: mine ? t('You updated your avatar') : t('{name} updated their avatar', { name }) }
    default:
      return { icon: 'ℹ️', text: d }
  }
}
