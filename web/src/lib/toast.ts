import { useSyncExternalStore } from 'react'
import { api } from './api'
import { t } from './i18n'
import type { Item } from './types'

/** A short message at the bottom of the screen ("Couldn't save. Try again."), shown from anywhere. */
export interface Toast {
  text: string
  id: number
  action?: { label: string; run: () => void }
}
let current: Toast | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

export function showToast(text: string, ms = 2600, action?: Toast['action']) {
  current = { text, id: Date.now(), action }
  listeners.forEach((l) => l())
  clearTimeout(timer)
  timer = setTimeout(hideToast, ms)
}

export function hideToast() {
  current = null
  listeners.forEach((l) => l())
}

export function useToast() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    () => current,
  )
}

/**
 * Delete straight away (no "are you sure?"), with "Undo" for a few seconds that puts it back.
 * For small things in lists (a shopping item, a packing item…). Resolves false if the delete failed.
 */
export async function removeWithUndo<T>(item: Item<T>, label: string, onChange: () => void): Promise<boolean> {
  try {
    await api.removeItem(item.id)
  } catch {
    showToast(t('Couldn’t delete it. Please try again.'))
    return false
  }
  onChange()
  showToast(t('Deleted “{text}”', { text: label }), 5000, {
    label: t('Undo'),
    run: () => {
      hideToast()
      api.addItem(item.kind, item.data, item.visibility).then(onChange, () => showToast(t('Couldn’t save. Please try again.')))
    },
  })
  return true
}
