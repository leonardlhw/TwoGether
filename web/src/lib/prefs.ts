import { useEffect } from 'react'
import { api } from './api'
import { useItems } from './hooks'
import type { Item } from './types'
import { syncIconFromAccount } from './appIcon'
import { photoBlob } from './photos'

/** My private settings the server needs for timed reminders (one "prefs" item each). */
export interface PrefsData {
  /** e.g. 'Asia/Kuala_Lumpur', so "3 pm" means my 3 pm. */
  tz: string
  /** The afternoon "drink some water" nudge; on unless I turn it off. */
  waterReminder?: boolean
  /** "Getting closer" check-in reminders (on unless false). */
  closerReminder?: boolean
  /** My home screen icon, kept on the server so Safari (where "Add to Home Screen" happens) knows it too. */
  appIcon?: { id: string; photoId?: string | null }
  /** The "drink water" reminder I send my partner: a default ('d0'…) or one of my own messages. */
  waterMsg?: string
  /** Notifications about my partner's everyday updates (meals, poops, water…); on unless I turn it off. */
  partnerActivity?: boolean
  /** When I last opened the 🔔 list (ISO); newer things count as unread. */
  inboxSeenAt?: string
  /** Which cards Us shows, and in what order. */
  usLayout?: { order: string[]; hidden: string[] }
  /** Reminder messages I wrote myself. */
  waterCustom?: string[]
  /** Share meals I log in Food to our chat (on unless false). */
  shareMeals?: boolean
  /** Share where I am with my partner (updated while the app is open). */
  shareLocation?: boolean
  /** Share moments I post to our chat (on unless false). */
  shareMoments?: boolean
  /** The + on Us: which quick actions I see, in my order (ids from QUICK_ACTIONS). */
  quickAdd?: string[]
  /** Every quick action there was when I last customised (newer ones show up for me too). */
  quickAddKnown?: string[]
}

export function myPrefs(items: Item<PrefsData>[] | null, me: string): Item<PrefsData> | null {
  return items?.find((p) => p.owner === me) ?? null
}

export function savePrefs(item: Item<PrefsData> | null, data: PrefsData) {
  return item ? api.updateItem(item.id, data, 'private') : api.addItem('prefs', data, 'private')
}

function phoneZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kuala_Lumpur'
  } catch {
    return 'Asia/Kuala_Lumpur'
  }
}

/** Keeps the server told which time zone this phone is in (it changes when travelling). */
export function useSyncTimeZone(me: string) {
  const prefs = useItems<PrefsData>('prefs')
  const item = myPrefs(prefs.data, me)
  const tz = phoneZone()
  useEffect(() => {
    if (!prefs.data || item?.data.tz === tz) return
    savePrefs(item, { ...item?.data, tz }).catch(() => {})
  }, [prefs.data, item, tz])
  // The icon I picked on another screen (or before re-adding the app) applies here too.
  useEffect(() => {
    syncIconFromAccount(item?.data.appIcon, photoBlob)
  }, [item?.data.appIcon?.id, item?.data.appIcon?.photoId])
}
