import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { api, getToken, onAuthChange } from './api'
import { getLang, onLangChange, type Lang } from './i18n'
import { getLiveStatus, isOnline, isTyping, onLiveStatus, onPresence, onTopic, type LiveStatus } from './live'
import type { Item, Space } from './types'

export function useToken(): string | null {
  return useSyncExternalStore(onAuthChange, getToken)
}

export function useLang(): Lang {
  return useSyncExternalStore(onLangChange, getLang)
}

/** Whether a member has the app open, and whether they are typing right now. */
export function usePresence(memberId: string | undefined): { online: boolean; typing: boolean } {
  const online = useSyncExternalStore(onPresence, () => (memberId ? isOnline(memberId) : false))
  const typing = useSyncExternalStore(onPresence, () => (memberId ? isTyping(memberId) : false))
  return { online, typing }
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
 */
function useLiveData<T>(topic: string, load: () => Promise<T>): Loaded<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const loadRef = useRef(load)
  loadRef.current = load

  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => onTopic((t) => (t === topic || t === '*') && reload()), [topic, reload])

  useEffect(() => {
    let cancelled = false
    loadRef.current().then(
      (result) => {
        if (cancelled) return
        setData(result)
        setError(null)
      },
      (e: Error) => !cancelled && setError(e.message),
    )
    return () => {
      cancelled = true
    }
  }, [version, topic])

  return { data, error, reload }
}

export function useSpace(): Loaded<Space> {
  return useLiveData('space', api.space)
}

/** Items of one kind. With `latest`, only the newest ones, newest first. */
export function useItems<T>(kind: string, latest?: number): Loaded<Item<T>[]> {
  return useLiveData(kind, () => api.listItems<T>(kind, latest))
}
