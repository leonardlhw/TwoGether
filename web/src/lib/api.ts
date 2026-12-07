import type { LocationData } from './location'
import { trackRequest } from './netStatus'
import { setCacheOwner } from './cache'
import { clearPending, isOffline, queueAdd, queueRemove, queueUpdate, rememberKinds } from './pending'
import { t } from './i18n'
import { timeKey } from './dates'
import { forgetPasscode } from './passcode'
import type { ISODate, Item, Space, SpaceState, Visibility } from './types'

/**
 * Talks to the Java server. The sign-in token lives in this browser's storage and is sent as
 * "Authorization: Bearer ..." with every request.
 */

const TOKEN_KEY = 'twogether.token'
const authListeners = new Set<() => void>()

function readToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

let token: string | null = readToken()
setCacheOwner(token)

export function getToken(): string | null {
  return token
}

export function setToken(next: string | null): void {
  if (next !== token) clearPending() // offline changes belong to whoever made them
  token = next
  setCacheOwner(next) // another account (or signed out): never show the old saved data
  try {
    if (next) localStorage.setItem(TOKEN_KEY, next)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Private browsing: the token still works until the page closes.
  }
  authListeners.forEach((listener) => listener())
}

export function onAuthChange(listener: () => void): () => void {
  authListeners.add(listener)
  return () => authListeners.delete(listener)
}

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** Every call to the server: the status bar (NetStatus) shows saves that take a moment and weak connections. */
function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  return trackRequest(method !== 'GET' && !QUIET.test(path), () => send<T>(method, path, body))
}

/** Writes the app makes by itself (reading lists, bills, push, read receipts, location): never "Saving…". */
const QUIET = /^\/api\/(items\/query|bills\/run|push\/|location)|\/opened/

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  // On a shaky connection a request can stall for minutes: give up after 12 s so it can be retried.
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 12_000)
  let res: Response
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: abort.signal })
  } catch {
    throw new ApiError(t("Can't reach TwoGether right now. Check your connection and try again."), 0)
  } finally {
    clearTimeout(timer)
  }

  if (res.status === 401 && token && !path.startsWith('/api/auth/')) {
    setToken(null) // the sign-in expired or was revoked: back to the sign-in screen
  }
  if (!res.ok) {
    let message = t('Something went wrong. Please try again.')
    try {
      const json = await res.json()
      if (typeof json?.error === 'string') message = t(json.error) // the server's message, in Chinese when we know it
    } catch {
      // not JSON: keep the generic message
    }
    throw new ApiError(message, res.status)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

/** A write straight to the server (no offline queue). */
// Sent in the background (the offline queue and chat's outbox show their own state): never "Saving…".
export const sendWrite = (method: string, path: string, body?: unknown) => trackRequest(false, () => send<unknown>(method, path, body))

/** Try now; with no connection, keep it on this phone (shown straight away) and send it later. */
async function orLater<T>(now: () => Promise<T>, later: () => T): Promise<T> {
  try {
    return await now()
  } catch (e) {
    if (isOffline(e)) return later()
    throw e
  }
}

export interface SetUpInput {
  username: string
  password: string
  displayName: string
  startDate: ISODate | null
}

export interface JoinInput {
  inviteCode: string
  username: string
  password: string
  displayName: string
}

interface ListQuery {
  kind: string
  latest?: number
  since?: string
  /** Send a fingerprint of the ids instead of all of them (we rebuild the list and check it). */
  hashIds?: boolean
}
interface ListResult {
  ids: string[] | null
  items: Item<unknown>[]
  count?: number | null
  idsHash?: string | null
}

/** Same as the server's ItemController.idsHash: FNV-1a (32 bits) over "id,id,…". */
export function idsHash(ids: string[]): string {
  let h = 0x811c9dc5
  ids.forEach((id, n) => {
    if (n > 0) h = Math.imul(h ^ 44, 0x01000193)
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193)
  })
  return (h >>> 0).toString(16).padStart(8, '0')
}
interface Waiting {
  query: ListQuery
  resolve: (result: ListResult) => void
  reject: (e: unknown) => void
}

/**
 * Lists asked for at the same moment (a screen opening, or every screen after reconnecting) go to the
 * server as one request instead of one each.
 */
let waiting: Waiting[] = []
function queryList(query: ListQuery): Promise<ListResult> {
  return new Promise((resolve, reject) => {
    waiting.push({ query, resolve, reject })
    if (waiting.length === 1) setTimeout(sendWaiting, 0)
  })
}

async function sendWaiting() {
  const batch = waiting
  waiting = []
  for (let i = 0; i < batch.length; i += 60) {
    const part = batch.slice(i, i + 60)
    request<{ results: ListResult[] }>('POST', '/api/items/query', { queries: part.map((w) => w.query) }).then(
      ({ results }) => part.forEach((w, n) => w.resolve(results[n])),
      (e) => part.forEach((w) => w.reject(e)),
    )
  }
}

/**
 * A list of items. Given what this phone already has, only asks for what changed since then, and puts
 * the list back together from the ids the server sends.
 */
async function listItems<T>(kind: string, latest?: number, have?: Item<T>[] | null, sendIds = false): Promise<Item<T>[]> {
  let since: string | undefined
  for (const item of have ?? []) if (!since || timeKey(item.updatedAt) > since) since = timeKey(item.updatedAt)
  // Whole lists we already have: the server only sends what changed plus a fingerprint of the ids.
  const hashIds = !!since && latest === undefined && !sendIds
  const result = await queryList({ kind, latest, since, ...(hashIds ? { hashIds } : {}) })
  const fresh = result.items as Item<T>[]
  rememberKinds(fresh)
  if (result.idsHash) {
    // Put our copy and the changes together in the server's order (oldest first), and check it.
    const byId = new Map<string, Item<T>>()
    for (const item of have ?? []) byId.set(item.id, item)
    for (const item of fresh) byId.set(item.id, item)
    const list = [...byId.values()].sort((a, b) => timeKey(a.createdAt).localeCompare(timeKey(b.createdAt)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    if (list.length === result.count && idsHash(list.map((i) => i.id)) === result.idsHash) return list
    return listItems(kind, latest, have, true) // something was deleted (or order differs): get the ids
  }
  if (!result.ids) return fresh
  const byId = new Map<string, Item<T>>()
  for (const item of have ?? []) byId.set(item.id, item)
  for (const item of fresh) byId.set(item.id, item)
  const list = result.ids.map((id) => byId.get(id))
  if (list.some((item) => !item)) return listItems(kind, latest) // our copy was missing something: load it whole
  return list as Item<T>[]
}

export const api = {
  status: () => request<{ state: SpaceState }>('GET', '/api/status'),

  setUp: async (input: SetUpInput) => setToken((await request<{ token: string }>('POST', '/api/auth/setup', input)).token),
  join: async (input: JoinInput) => setToken((await request<{ token: string }>('POST', '/api/auth/join', input)).token),
  signIn: async (username: string, password: string) =>
    setToken((await request<{ token: string }>('POST', '/api/auth/login', { username, password })).token),
  signOut: async () => {
    try {
      await request<void>('POST', '/api/auth/logout')
    } finally {
      forgetPasscode() // the passcode belongs to this sign-in on this phone
      setToken(null)
    }
  },

  space: () => request<Space>('GET', '/api/space'),
  updateSpace: (name: string, startDate: ISODate | null) => request<Space>('PUT', '/api/space', { name, startDate }),
  /** My full name, short display name ('' to use my first name) and birthday. */
  updateMe: (fullName: string, nickname: string, birthday: ISODate | null, gender: string) =>
    request<Space>('PUT', '/api/me', { fullName, nickname, birthday, gender }),
  leave: async () => {
    await request<void>('DELETE', '/api/me')
    setToken(null)
  },
  requestLeave: () => request<Space>('POST', '/api/me/leave-request'),
  approveLeave: () => request<void>('POST', '/api/me/leave-request/approve'),
  cancelLeave: () => request<Space>('DELETE', '/api/me/leave-request'),
  /** Signs me out on every other phone and browser. */
  signOutEverywhere: () => request<void>('POST', '/api/auth/logout-all'),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>('PUT', '/api/me/password', { currentPassword, newPassword }),
  /** A fresh invite code (the old one stops working). */
  newInviteCode: () => request<Space>('POST', '/api/space/invite'),
  runBills: () => request<void>('POST', '/api/bills/run'),
  /** A shop page's picture and title (read by the server), for the wishlist. */
  /** I opened a letter written to me: the writer can see it was opened. */
  letterOpened: (id: string, earlier = false) => request<unknown>('POST', `/api/items/${id}/opened${earlier ? '?earlier=true' : ''}`),
  linkPreview: (url: string) => request<{ title: string; image: string }>('GET', `/api/link-preview?url=${encodeURIComponent(url)}`),
  exportData: () => request<unknown>('GET', '/api/export'),

  /** Uploads an image (already shrunk by the app) and returns its id. */
  uploadPhoto: (image: Blob): Promise<string> => trackRequest(true, async () => {
    let res: Response
    try {
      // A weak connection can stall an upload for minutes: give up after 60 s so it says so.
      res = await fetch('/api/photos', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token ?? ''}`, 'Content-Type': image.type || 'image/jpeg' },
        body: image,
        signal: AbortSignal.timeout(60_000),
      })
    } catch {
      throw new ApiError(t("Can't reach TwoGether right now. Check your connection and try again."), 0)
    }
    if (!res.ok) throw new ApiError(t('Could not upload the photo. Try a smaller one.'), res.status)
    return (await res.json()).id
  }),
  removePhoto: (id: string) => request<void>('DELETE', `/api/photos/${id}`),

  pushKey: () => request<{ publicKey: string }>('GET', '/api/push/key'),
  pushSubscribe: (subscription: PushSubscriptionJSON, lang: string) =>
    request<void>('POST', '/api/push/subscribe', { endpoint: subscription.endpoint, keys: subscription.keys, lang }),
  pushUnsubscribe: (endpoint: string) => request<void>('POST', '/api/push/unsubscribe', { endpoint }),
  pushTest: () => request<{ phones: number }>('POST', '/api/push/test'),

  /** Where I am now (only while I share it); the server adds the place name. */
  putLocation: (spot: { lat: number; lng: number; accuracy?: number; lang: string }) => request<Item<LocationData>>('PUT', '/api/location', spot),
  stopLocation: () => request<void>('DELETE', '/api/location'),

  /**
   * Without `latest`: every item of that kind, oldest first. With it: the newest ones, newest first.
   * Pass the list this phone already has to download only what changed.
   */
  listItems,
  /** The `n` items of a kind just older than `item` (newest first): the next page back in a long chat. */
  olderItems: <T,>(kind: string, item: { createdAt: string; id: string }, n: number) =>
    request<Item<T>[]>('GET', `/api/items?kind=${encodeURIComponent(kind)}&latest=${n}&beforeAt=${encodeURIComponent(item.createdAt)}&beforeId=${item.id}`),
  addItem: <T>(kind: string, data: T, visibility: Visibility = 'shared') =>
    orLater(
      () => request<Item<T>>('POST', '/api/items', { kind, data, visibility }),
      () => queueAdd(kind, data, visibility),
    ),
  updateItem: <T>(id: string, data: T, visibility?: Visibility) =>
    id.startsWith('local-')
      ? Promise.resolve(queueUpdate(id, data, visibility))
      : orLater(
          () => request<Item<T>>('PUT', `/api/items/${id}`, { data, visibility }),
          () => queueUpdate(id, data, visibility),
        ),
  removeItem: (id: string) =>
    id.startsWith('local-')
      ? Promise.resolve(queueRemove(id))
      : orLater(
          () => request<void>('DELETE', `/api/items/${id}`),
          () => queueRemove(id),
        ),
}
