import { useSyncExternalStore } from 'react'

/**
 * A 4-digit passcode that locks the app on this phone (someone picking it up can't read our chat).
 * Only a salted, slow hash is kept (PBKDF2), never the digits. It's this phone's own setting: signing
 * out removes it, and signing in again with the password is the way back in if it's forgotten.
 */
const KEY = 'twogether.passcode'
const UNLOCKED_KEY = 'twogether.unlockedAt'
const TRIES_KEY = 'twogether.passcodeTries'
export const MAX_TRIES = 5
export const WAIT_SECONDS = 30

export interface PasscodeSetting {
  salt: string
  hash: string
  /** Ask again after the app has been away this many minutes (0 = every time). */
  after: number
}

const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function read(): PasscodeSetting | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as PasscodeSetting) : null
  } catch {
    return null
  }
}

let setting = read()

export function usePasscode(): PasscodeSetting | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => setting,
  )
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')

async function hashOf(code: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 150_000 }, key, 256)
  return hex(bits)
}

export const isFourDigits = (code: string) => /^\d{4}$/.test(code)

export async function setPasscode(code: string, after: number) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)).buffer)
  setting = { salt, hash: await hashOf(code, salt), after }
  try {
    localStorage.setItem(KEY, JSON.stringify(setting))
  } catch {
    // private mode: it lasts until the app is closed
  }
  markUnlocked()
  emit()
}

export function setLockAfter(after: number) {
  if (!setting) return
  setting = { ...setting, after }
  try {
    localStorage.setItem(KEY, JSON.stringify(setting))
  } catch {
    // keep it for now
  }
  emit()
}

export function forgetPasscode() {
  setting = null
  try {
    localStorage.removeItem(KEY)
    localStorage.removeItem(UNLOCKED_KEY)
    localStorage.removeItem(TRIES_KEY)
  } catch {
    // nothing kept
  }
  emit()
}

/** Wrong tries in a row, and until when to wait after too many. */
export function triesState(): { count: number; waitUntil: number } {
  try {
    return JSON.parse(localStorage.getItem(TRIES_KEY) ?? '') as { count: number; waitUntil: number }
  } catch {
    return { count: 0, waitUntil: 0 }
  }
}

function saveTries(s: { count: number; waitUntil: number }) {
  try {
    localStorage.setItem(TRIES_KEY, JSON.stringify(s))
  } catch {
    // counted for now only
  }
}

/** Checks the digits. Too many wrong tries in a row: a short wait before the next. */
export async function checkPasscode(code: string): Promise<'ok' | 'wrong' | 'wait'> {
  if (!setting) return 'ok'
  const tries = triesState()
  if (Date.now() < tries.waitUntil) return 'wait'
  if ((await hashOf(code, setting.salt)) === setting.hash) {
    saveTries({ count: 0, waitUntil: 0 })
    markUnlocked()
    return 'ok'
  }
  const count = tries.count + 1
  saveTries(count >= MAX_TRIES ? { count: 0, waitUntil: Date.now() + WAIT_SECONDS * 1000 } : { count, waitUntil: 0 })
  return count >= MAX_TRIES ? 'wait' : 'wrong'
}

/** Remember the moment the app was last open and unlocked (to know when to ask again). */
export function markUnlocked(at = Date.now()) {
  try {
    sessionStorage.setItem(UNLOCKED_KEY, String(at))
  } catch {
    // ask again next time
  }
}

/** Should the lock show now: never unlocked in this visit, or away longer than allowed. */
export function needsUnlock(s: PasscodeSetting | null, now = Date.now()): boolean {
  if (!s) return false
  let at = 0
  try {
    at = Number(sessionStorage.getItem(UNLOCKED_KEY) ?? 0)
  } catch {
    at = 0
  }
  return !at || now - at > s.after * 60_000
}

/** Exposed for tests. */
export const _hashOf = hashOf
