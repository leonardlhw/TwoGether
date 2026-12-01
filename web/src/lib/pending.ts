import { useSyncExternalStore } from 'react'
import { ApiError, sendWrite } from './api'
import { readCache } from './cache'
import { onLiveStatus } from './live'
import type { Item, Visibility } from './types'

/**
 * Changes made while offline (adding, editing or deleting anything: an expense, a meal, a to-do,
 * a glass of water). They show on screen straight away, are kept on this phone, and go to the
 * server in order once we're back online. Chat has its own outbox (it shows "not sent" bubbles).
 */
export type PendingOp =
  | { op: 'add'; key: string; kind: string; data: unknown; visibility: Visibility; owner: string; at: string }
  | { op: 'update'; key: string; kind: string | null; id: string; data: unknown; visibility?: Visibility; at: string }
  | { op: 'remove'; key: string; kind: string | null; id: string; at: string }

const KEY = 'twogether.pending'
const listeners = new Set<() => void>()
const topicListeners = new Set<(kind: string) => void>()
let ops: PendingOp[] = read()

function read(): PendingOp[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

function set(next: PendingOp[]) {
  ops = next
  try {
    localStorage.setItem(KEY, JSON.stringify(ops))
  } catch {
    // still shown until the app closes
  }
  listeners.forEach((l) => l())
}

const newKey = () => `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
export const isLocalId = (id: string) => id.startsWith('local-')

/** Which kind an item id belongs to, from what this phone has saved, so the right list updates. */
function kindOf(id: string): string | null {
  const add = ops.find((o) => o.op === 'add' && o.key === id)
  if (add) return (add as { kind: string }).kind
  return knownKinds.get(id) ?? null
}
const knownKinds = new Map<string, string>()
/** Lists tell us which kind each id is (cheap, and lets an offline edit update the right screen). */
export function rememberKinds(items: Item<unknown>[] | null | undefined) {
  for (const i of items ?? []) knownKinds.set(i.id, i.kind)
}

/** Whether an error means "no connection / server asleep" (worth keeping for later), not "the server said no". */
export function isOffline(e: unknown) {
  return !(e instanceof ApiError) || e.status === 0 || e.status === 502 || e.status === 503 || e.status === 504
}

export function queueAdd<T>(kind: string, data: T, visibility: Visibility): Item<T> {
  const owner = readCache<{ me: string }>('space')?.me ?? ''
  const at = new Date().toISOString()
  const op: PendingOp = { op: 'add', key: newKey(), kind, data, visibility, owner, at }
  set([...ops, op])
  topicListeners.forEach((l) => l(kind))
  return { id: op.key, kind, owner, visibility, data, createdAt: at, updatedAt: at }
}

export function queueUpdate<T>(id: string, data: T, visibility?: Visibility): Item<T> {
  const at = new Date().toISOString()
  const kind = kindOf(id)
  if (isLocalId(id)) {
    // Not on the server yet: just change what we'll send.
    set(ops.map((o) => (o.op === 'add' && o.key === id ? { ...o, data, visibility: visibility ?? o.visibility } : o)))
  } else if (ops.some((o) => o.op === 'update' && o.id === id)) {
    // Already waiting to change this item: only the newest version needs to go (an update sends the whole item).
    set(ops.map((o) => (o.op === 'update' && o.id === id ? { ...o, data, visibility: visibility ?? o.visibility, at } : o)))
  } else {
    set([...ops, { op: 'update', key: newKey(), kind, id, data, visibility, at }])
  }
  if (kind) topicListeners.forEach((l) => l(kind))
  const owner = readCache<{ me: string }>('space')?.me ?? ''
  return { id, kind: kind ?? '', owner, visibility: visibility ?? 'shared', data, createdAt: at, updatedAt: at }
}

export function queueRemove(id: string) {
  const kind = kindOf(id)
  if (isLocalId(id)) set(ops.filter((o) => !(o.key === id) && !(o.op !== 'add' && o.id === id)))
  else set([...ops, { op: 'remove', key: newKey(), kind, id, at: new Date().toISOString() }])
  if (kind) topicListeners.forEach((l) => l(kind))
}

/** A list as it will be once our offline changes reach the server. */
export function withPending<T>(kind: string, list: Item<T>[] | null, newestFirst: boolean): Item<T>[] | null {
  if (!ops.length) return list
  const mine = ops.filter((o) => (o.op === 'add' ? o.kind === kind : o.kind === kind || o.kind === null))
  if (!mine.length) return list
  let out = [...(list ?? [])]
  for (const o of mine) {
    if (o.op === 'add') {
      const item = { id: o.key, kind, owner: o.owner, visibility: o.visibility, data: o.data as T, createdAt: o.at, updatedAt: o.at }
      out = newestFirst ? [item, ...out] : [...out, item]
    } else if (o.op === 'update') {
      out = out.map((i) => (i.id === o.id ? { ...i, data: o.data as T, visibility: o.visibility ?? i.visibility, updatedAt: o.at } : i))
    } else {
      out = out.filter((i) => i.id !== o.id)
    }
  }
  return out
}

let flushing = false
/** Send everything waiting, oldest first. Stops at the first one that can't get through yet. */
export async function flushPending() {
  if (flushing || !ops.length) return
  flushing = true
  const touched = new Set<string>()
  try {
    while (ops.length) {
      const o = ops[0]
      try {
        if (o.op === 'add') {
          const saved = await sendWrite('POST', '/api/items', { kind: o.kind, data: o.data, visibility: o.visibility })
          const realId = (saved as { id: string }).id
          knownKinds.set(realId, o.kind)
          // Later changes to this item now point at its real id.
          set(ops.slice(1).map((x) => (x.op !== 'add' && x.id === o.key ? { ...x, id: realId } : x)))
          touched.add(o.kind)
        } else {
          if (o.op === 'update') await sendWrite('PUT', `/api/items/${o.id}`, { data: o.data, visibility: o.visibility })
          else await sendWrite('DELETE', `/api/items/${o.id}`)
          set(ops.slice(1))
          if (o.kind) touched.add(o.kind)
        }
      } catch (e) {
        if (isOffline(e)) break
        set(ops.slice(1)) // the server said no (gone, not allowed): drop it rather than block the rest
      }
    }
  } finally {
    flushing = false
    touched.forEach((k) => topicListeners.forEach((l) => l(k)))
  }
}

/** A local change happened to this kind: screens showing it re-read the list. */
export function onPendingTopic(l: (kind: string) => void) {
  topicListeners.add(l)
  return () => {
    topicListeners.delete(l)
  }
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** Saved quietly in the background (read receipts, "seen", settings): never worth a "waiting" note. */
const BACKGROUND = new Set(['chat_status', 'moment_seen', 'prefs'])
export const isBackground = (o: PendingOp) => !!o.kind && BACKGROUND.has(o.kind)

export function usePending(): PendingOp[] {
  return useSyncExternalStore(subscribe, () => ops)
}

/** Everything waiting, oldest first. */
export const pendingOps = () => ops

export function clearPending() {
  set([])
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void flushPending())
  onLiveStatus((s) => s === 'live' && void flushPending())
  if (ops.length) setTimeout(() => void flushPending(), 3000)
  setInterval(() => ops.length && navigator.onLine && void flushPending(), 30_000)
}
