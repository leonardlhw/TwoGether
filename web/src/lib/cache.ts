/**
 * A copy of what each screen last loaded, kept on this phone, so the app opens instantly
 * (even while the free server is still waking up) and then refreshes in the background.
 * Tied to the signed-in account and wiped on sign-out.
 */
const PREFIX = 'twogether.cache.'
const memory = new Map<string, unknown>()
let owner = ''

/** Which account the cache belongs to (a short fingerprint of the sign-in token, never the token). */
export function setCacheOwner(token: string | null) {
  const next = token ? fingerprint(token) : ''
  if (next === owner) return
  owner = next
  memory.clear()
  if (!token) clearCache()
}

function fingerprint(token: string): string {
  let h = 2166136261
  for (let i = 0; i < token.length; i++) h = Math.imul(h ^ token.charCodeAt(i), 16777619) >>> 0
  return h.toString(36)
}

function storageKey(key: string) {
  return `${PREFIX}${owner}.${key}`
}

export function readCache<T>(key: string): T | null {
  if (!owner) return null
  if (memory.has(key)) return memory.get(key) as T
  try {
    const raw = localStorage.getItem(storageKey(key))
    if (!raw) return null
    const value = JSON.parse(raw) as T
    memory.set(key, value)
    return value
  } catch {
    return null
  }
}

export function writeCache(key: string, value: unknown) {
  if (!owner) return
  memory.set(key, value)
  try {
    localStorage.setItem(storageKey(key), JSON.stringify(value))
  } catch {
    // Phone storage full: drop the saved copies (they are only a speed-up) and carry on.
    clearCache(false)
  }
}

/** Removes every saved copy (and saved photos) from this phone. */
export function clearCache(photosToo = true) {
  memory.clear()
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k)
  } catch {
    // nothing saved
  }
  if (photosToo && 'caches' in window) caches.delete(PHOTO_CACHE).catch(() => {})
}

/** Photos and voice messages never change once uploaded, so they are kept here after the first download. */
export const PHOTO_CACHE = 'twogether-photos-v1'
