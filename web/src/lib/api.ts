import { setCacheOwner } from './cache'
import { t } from './i18n'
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

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let res: Response
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new ApiError(t("Can't reach TwoGether right now. Check your connection and try again."), 0)
  }

  if (res.status === 401 && token && !path.startsWith('/api/auth/')) {
    setToken(null) // the sign-in expired or was revoked: back to the sign-in screen
  }
  if (!res.ok) {
    let message = t('Something went wrong. Please try again.')
    try {
      const json = await res.json()
      if (typeof json?.error === 'string') message = json.error
    } catch {
      // not JSON: keep the generic message
    }
    throw new ApiError(message, res.status)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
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
  runBills: () => request<void>('POST', '/api/bills/run'),
  exportData: () => request<unknown>('GET', '/api/export'),

  /** Uploads an image (already shrunk by the app) and returns its id. */
  uploadPhoto: async (image: Blob): Promise<string> => {
    let res: Response
    try {
      res = await fetch('/api/photos', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token ?? ''}`, 'Content-Type': image.type || 'image/jpeg' },
        body: image,
      })
    } catch {
      throw new ApiError(t("Can't reach TwoGether right now. Check your connection and try again."), 0)
    }
    if (!res.ok) throw new ApiError(t('Could not upload the photo. Try a smaller one.'), res.status)
    return (await res.json()).id
  },
  removePhoto: (id: string) => request<void>('DELETE', `/api/photos/${id}`),

  pushKey: () => request<{ publicKey: string }>('GET', '/api/push/key'),
  pushSubscribe: (subscription: PushSubscriptionJSON, lang: string) =>
    request<void>('POST', '/api/push/subscribe', { endpoint: subscription.endpoint, keys: subscription.keys, lang }),
  pushUnsubscribe: (endpoint: string) => request<void>('POST', '/api/push/unsubscribe', { endpoint }),
  pushTest: () => request<{ phones: number }>('POST', '/api/push/test'),

  /** Without `latest`: every item of that kind, oldest first. With it: the newest ones, newest first. */
  listItems: <T>(kind: string, latest?: number) =>
    request<Item<T>[]>('GET', `/api/items?kind=${encodeURIComponent(kind)}${latest ? `&latest=${latest}` : ''}`),
  addItem: <T>(kind: string, data: T, visibility: Visibility = 'shared') =>
    request<Item<T>>('POST', '/api/items', { kind, data, visibility }),
  updateItem: <T>(id: string, data: T, visibility?: Visibility) =>
    request<Item<T>>('PUT', `/api/items/${id}`, { data, visibility }),
  removeItem: (id: string) => request<void>('DELETE', `/api/items/${id}`),
}
