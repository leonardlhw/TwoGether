import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { usePending, withPending } from './pending'
import { api, getToken, onAuthChange } from './api'
import { getLang, onLangChange, type Lang } from './i18n'
import { getLiveStatus, isOnline, isTyping, lastActiveOf, onLiveStatus, onPresence, onTopic, type LiveStatus } from './live'
import type { Item, Space } from './types'
import { readCache, writeCache } from './cache'

export function useToken(): string | null {
  return useSyncExternalStore(onAuthChange, getToken)
}

export function useLang(): Lang {
  return useSyncExternalStore(onLangChange, getLang)
}

/** Whether a member has the app open, and whether they are typing right now. */
export function usePresence(memberId: string | undefined): { online: boolean; typing: boolean; lastActive?: string } {
  const online = useSyncExternalStore(onPresence, () => (memberId ? isOnline(memberId) : false))
  const typing = useSyncExternalStore(onPresence, () => (memberId ? isTyping(memberId) : false))
  const lastActive = useSyncExternalStore(onPresence, () => (memberId ? lastActiveOf(memberId) : undefined))
  return { online, typing, lastActive }
}

export function useLiveStatus(): LiveStatus {
  return useSyncExternalStore(onLiveStatus, getLiveStatus)
}

interface Loaded<T> {
  data: T | null
  error: string | null
  reload: () => void
}

/**
 * Loads data with `load`, and loads it again whenever the server announces a change to
 * `topic` (or after a reconnect). Keeps showing the last data while reloading.
 * With a `cacheKey`, it starts from the copy saved on this phone, so screens appear instantly.
 */
function useLiveData<T>(topic: string, load: () => Promise<T>, cacheKey?: string, merge?: (current: T, item: unknown) => T): Loaded<T> {
  const [data, setData] = useState<T | null>(() => (cacheKey ? readCache<T>(cacheKey) : null))
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const loadRef = useRef(load)
  loadRef.current = load

  const reload = useCallback(() => setVersion((v) => v + 1), [])

  const mergeRef = useRef(merge)
  mergeRef.current = merge
  useEffect(
    () =>
      onTopic((t, item) => {
        if (t !== topic && t !== '*') return
        // The live update carried the item itself: show it now; the reload just confirms.
        if (item && mergeRef.current) setData((current) => (current ? mergeRef.current!(current, item) : current))
        reload()
      }),
    [topic, reload],
  )

  useEffect(() => {
    let cancelled = false
    loadRef.current().then(
      (result) => {
        if (cancelled) return
        setData(result)
        setError(null)
        if (cacheKey) writeCache(cacheKey, result)
      },
      (e: Error) => !cancelled && setError(e.message),
    )
    return () => {
      cancelled = true
    }
  }, [version, topic, cacheKey])

  return { data, error, reload }
}

export function useSpace(): Loaded<Space> {
  return useLiveData('space', api.space, 'space')
}

/** Items of one kind. With `latest`, only the newest ones, newest first. */
export function useItems<T>(kind: string, latest?: number): Loaded<Item<T>[]> {
  const key = `items.${kind}.${latest ?? 'all'}`
  const loaded = useLiveData(kind, () => api.listItems<T>(kind, latest, readCache<Item<T>[]>(key)), key, (list, raw) =>
    upsert(list, raw as Item<T>, latest),
  )
  // Our offline changes, on top of what the server has, until they're sent.
  const pending = usePending()
  const data = useMemo(() => withPending(kind, loaded.data, latest !== undefined), [kind, loaded.data, latest, pending])
  return data === loaded.data ? loaded : { ...loaded, data }
}

/** A list with one item put in: replaced where it is, or added (newest first for "latest" lists). */
function upsert<T>(list: Item<T>[], item: Item<T>, latest?: number): Item<T>[] {
  if (!item || typeof item !== 'object' || !item.id) return list
  const at = list.findIndex((x) => x.id === item.id)
  if (at >= 0) return list[at].updatedAt > item.updatedAt ? list : list.map((x, i) => (i === at ? item : x))
  if (latest !== undefined) return [item, ...list].slice(0, latest)
  return [...list, item]
}
