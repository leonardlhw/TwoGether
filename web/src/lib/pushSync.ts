import { api } from './api'
import { getLang } from './i18n'

/**
 * Keeps phone notifications on across updates. A new version of the app can leave this
 * phone without its push subscription (or the server can drop a stale one), so on every
 * open we quietly subscribe again and tell the server, as long as notifications were
 * turned on here and the phone still allows them.
 */
const WANTED_KEY = 'twogether.pushWanted'

export function setPushWanted(on: boolean) {
  try {
    if (on) localStorage.setItem(WANTED_KEY, '1')
    else localStorage.setItem(WANTED_KEY, '0')
  } catch {
    // not remembered: the next open just won't fix it by itself
  }
}

/** On unless I turned them off here ('0'). Not set yet counts as wanted. */
export function pushWanted(): boolean {
  try {
    return localStorage.getItem(WANTED_KEY) !== '0'
  } catch {
    return true
  }
}

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4)
  const raw = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** Subscribe (or reuse the subscription) and send it to the server. Needs permission already granted. */
export async function subscribePush(): Promise<boolean> {
  const reg = await navigator.serviceWorker.ready
  const { publicKey } = await api.pushKey()
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }))
  await api.pushSubscribe(sub.toJSON(), getLang())
  return true
}

/**
 * What a quiet check on open found: 'ok' (on, or turned off on purpose), or 'ask' when
 * notifications were on but the phone forgot its permission, so one tap is needed.
 */
export async function syncPush(): Promise<'ok' | 'ask'> {
  if (!pushSupported() || !pushWanted()) return 'ok'
  const permission = Notification.permission
  if (permission === 'denied') return 'ok' // only the phone's Settings can change that
  if (permission === 'default') {
    // Never asked on this phone yet, or the update reset it: offer a one-tap fix.
    return 'ask'
  }
  try {
    await subscribePush()
  } catch {
    // offline or the server is asleep: try again next time
  }
  return 'ok'
}

/** After a tap: ask the phone, then subscribe. */
export async function enablePush(): Promise<boolean> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return false
  setPushWanted(true)
  return subscribePush()
}
