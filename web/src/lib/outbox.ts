import { useSyncExternalStore } from 'react'
import { ApiError, sendWrite } from './api'
import { onLiveStatus } from './live'

/**
 * Chat messages waiting to go out. A message is shown straight away; if there is no
 * connection it stays here, marked "not sent", and goes out by itself once we're back online
 * (or when it's tapped). Kept on this phone, so closing the app doesn't lose it.
 */
export interface Outgoing {
  key: string
  data: Record<string, unknown>
  at: string
  /**
   * 'sending' now, 'waiting' for a connection, 'failed' (the server said no: only a tap retries), or
   * 'sent': on the server, kept here (as `item`) until the chat list has it, so the bubble never blinks.
   */
  state: 'sending' | 'waiting' | 'failed' | 'sent'
  item?: { id: string; owner: string; createdAt: string; updatedAt: string; visibility: string; kind: string; data: Record<string, unknown> }
}

const KEY = 'twogether.outbox'
const listeners = new Set<() => void>()
let list: Outgoing[] = read()
const sentListeners = new Set<() => void>()

function read(): Outgoing[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Outgoing[]
    // Anything that was mid-send when the app closed is waiting now; sent ones are in the chat already.
    return Array.isArray(saved) ? saved.filter((o) => o.state !== 'sent').map((o) => (o.state === 'sending' ? { ...o, state: 'waiting' } : o)) : []
  } catch {
    return []
  }
}

function set(next: Outgoing[]) {
  list = next
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // still shown until the app closes
  }
  listeners.forEach((l) => l())
}

/** Server id -> the key the bubble had while sending, so it keeps its place on screen (no re-mount). */
const localKeys = new Map<string, string>()
export const keyFor = (id: string) => localKeys.get(id) ?? id
export const wasSentFromHere = (id: string) => localKeys.has(id)

/** The chat list now has these messages: their outbox copies can go. */
export function settleSent(ids: string[]) {
  const done = new Set(ids)
  if (list.some((o) => o.state === 'sent' && o.item && done.has(o.item.id))) set(list.filter((o) => !(o.state === 'sent' && o.item && done.has(o.item.id))))
}

const patch = (key: string, state: Outgoing['state']) => set(list.map((o) => (o.key === key ? { ...o, state } : o)))

async function attempt(o: Outgoing): Promise<boolean> {
  patch(o.key, 'sending')
  try {
    const item = (await sendWrite('POST', '/api/items', { kind: 'chat', data: o.data, visibility: 'shared' })) as Outgoing['item']
    if (item?.id) {
      localKeys.set(item.id, o.key)
      set(list.map((x) => (x.key === o.key ? { ...x, state: 'sent', item } : x)))
      // In case the chat never shows it (closed meanwhile): let it go after a while.
      setTimeout(() => settleSent([item.id]), 15_000)
    } else {
      set(list.filter((x) => x.key !== o.key))
    }
    sentListeners.forEach((l) => l())
    return true
  } catch (e) {
    // No connection (status 0) or the server is waking up / busy: wait and try again later.
    const offline = !(e instanceof ApiError) || e.status === 0 || e.status >= 500
    patch(o.key, offline ? 'waiting' : 'failed')
    return false
  }
}

/** Send a chat message through the outbox. Resolves true once it's on the server. */
export function sendChat(data: Record<string, unknown>): Promise<boolean> {
  const o: Outgoing = { key: `out-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, data, at: new Date().toISOString(), state: 'sending' }
  set([...list, o])
  return attempt(o)
}

let flushing = false
/** Try everything still waiting, oldest first (so they arrive in order). */
export async function flushOutbox(includeFailed = false) {
  if (flushing) return
  flushing = true
  try {
    for (const o of [...list]) {
      if (o.state === 'sending' || o.state === 'sent' || (o.state === 'failed' && !includeFailed)) continue
      if (!(await attempt(o))) break
    }
  } finally {
    flushing = false
  }
}

export function retryOne(key: string) {
  const o = list.find((x) => x.key === key)
  if (o && o.state !== 'sending' && o.state !== 'sent') void attempt(o)
}

export function discardOne(key: string) {
  set(list.filter((x) => x.key !== key))
}

export function onOutboxSent(listener: () => void): () => void {
  sentListeners.add(listener)
  return () => {
    sentListeners.delete(listener)
  }
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function useOutbox(): Outgoing[] {
  return useSyncExternalStore(subscribe, () => list)
}

// Back online, or the live connection came back: send what's waiting.
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void flushOutbox())
  onLiveStatus((s) => s === 'live' && void flushOutbox())
  if (list.length) setTimeout(() => void flushOutbox(), 3000)
  // Every so often too, in case neither of those fires (the server was asleep).
  setInterval(() => list.some((o) => o.state === 'waiting') && navigator.onLine && void flushOutbox(), 30_000)
}

function onNetwork(l: () => void) {
  window.addEventListener('online', l)
  window.addEventListener('offline', l)
  return () => {
    window.removeEventListener('online', l)
    window.removeEventListener('offline', l)
  }
}

/** Whether this phone has a connection at all (as far as the browser knows). */
export function useNetworkOnline(): boolean {
  return useSyncExternalStore(onNetwork, () => navigator.onLine)
}
