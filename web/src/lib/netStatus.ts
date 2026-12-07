import { useSyncExternalStore } from 'react'

/**
 * What the app is doing over the network right now, for the status bar at the top (NetStatus):
 * photos uploading (with how many are done), a save that's taking a moment, and whether the
 * connection looks weak. api.ts and photos.ts report here; nothing else needs to.
 */
export interface NetState {
  /** Photos being sent: how many are done out of how many. */
  upload: { done: number; total: number } | null
  /** A save (anything but a plain read) has been going for a moment: worth saying "Saving…". */
  saving: boolean
  /** Something has been waiting a long time: the connection is weak. */
  slow: boolean
  /** Requests still waiting for an answer (reads and saves). */
  waiting: number
}

/** How long a save runs before we say "Saving…" (quick ones shouldn't flash a bar). */
export const SAVING_AFTER_MS = 700
/** How long one request (or one photo) may take before we call the connection weak. */
export const SLOW_AFTER_MS = 5000

let state: NetState = { upload: null, saving: false, slow: false, waiting: 0 }
let writes = 0
const listeners = new Set<() => void>()

function set(patch: Partial<NetState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

/** The phone itself says the connection is poor (Android; iPhone doesn't tell). */
function weakNetwork(): boolean {
  const type = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType
  return type === 'slow-2g' || type === '2g'
}

/** Runs one request and keeps the status bar up to date while it waits. */
export async function trackRequest<T>(write: boolean, run: () => Promise<T>): Promise<T> {
  const started = Date.now()
  if (write) writes++
  set({ waiting: state.waiting + 1, ...(weakNetwork() ? { slow: true } : {}) })
  const savingTimer = write ? setTimeout(() => writes > 0 && set({ saving: true }), SAVING_AFTER_MS) : undefined
  const slowTimer = setTimeout(() => set({ slow: true }), SLOW_AFTER_MS)
  try {
    return await run()
  } finally {
    clearTimeout(savingTimer)
    clearTimeout(slowTimer)
    if (write) writes--
    // A quick answer means the connection is fine again.
    const quick = Date.now() - started < SLOW_AFTER_MS / 2
    set({ waiting: state.waiting - 1, saving: writes > 0 && state.saving, ...(quick && !weakNetwork() ? { slow: false } : {}) })
  }
}

/** Photo uploads: call with (0, n) to start, after each photo, and with null when finished. */
export function setUploadProgress(progress: { done: number; total: number } | null) {
  set({ upload: progress })
}

/** One photo took long enough to call the connection weak (or came back quickly: not weak). */
export function reportPhotoTime(ms: number) {
  if (ms > SLOW_AFTER_MS) set({ slow: true })
  else if (ms < SLOW_AFTER_MS / 2 && !weakNetwork()) set({ slow: false })
}

export function useNetState(): NetState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

/** For tests. */
export function resetNetState() {
  writes = 0
  state = { upload: null, saving: false, slow: false, waiting: 0 }
}
