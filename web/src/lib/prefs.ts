import { useEffect } from 'react'
import { api } from './api'
import { useItems } from './hooks'
import type { Item } from './types'

/** My private settings the server needs for timed reminders (one "prefs" item each). */
export interface PrefsData {
  /** e.g. 'Asia/Kuala_Lumpur', so "3 pm" means my 3 pm. */
  tz: string
  /** The afternoon "drink some water" nudge; on unless I turn it off. */
  waterReminder?: boolean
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
}
