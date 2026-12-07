import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reportPhotoTime, resetNetState, setUploadProgress, trackRequest, useNetState } from './netStatus'

// Read the store without React: useSyncExternalStore isn't needed for the logic.
let current: ReturnType<typeof useNetState>
vi.mock('react', () => ({ useSyncExternalStore: (_s: unknown, get: () => typeof current) => get() }))
const read = () => useNetState()

function later<T>(ms: number, value: T) {
  return () => new Promise<T>((r) => setTimeout(() => r(value), ms))
}

describe('netStatus', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    resetNetState()
  })
  afterEach(() => vi.useRealTimers())

  it('says "Saving…" only when a save takes longer than a moment', async () => {
    const quick = trackRequest(true, later(300, 1))
    await vi.advanceTimersByTimeAsync(300)
    await quick
    expect(read().saving).toBe(false)

    const slow = trackRequest(true, later(2000, 1))
    await vi.advanceTimersByTimeAsync(800)
    expect(read().saving).toBe(true)
    await vi.advanceTimersByTimeAsync(1200)
    await slow
    expect(read().saving).toBe(false)
  })

  it('never says "Saving…" for reads', async () => {
    const p = trackRequest(false, later(2000, 1))
    await vi.advanceTimersByTimeAsync(1000)
    expect(read().saving).toBe(false)
    expect(read().waiting).toBe(1)
    await vi.advanceTimersByTimeAsync(1000)
    await p
    expect(read().waiting).toBe(0)
  })

  it('calls the connection weak after 5 s, and fine again after a quick answer', async () => {
    const p = trackRequest(false, later(6000, 1))
    await vi.advanceTimersByTimeAsync(5001)
    expect(read().slow).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    await p
    expect(read().slow).toBe(true)
    const q = trackRequest(false, later(100, 1))
    await vi.advanceTimersByTimeAsync(100)
    await q
    expect(read().slow).toBe(false)
  })

  it('keeps counts right when a request fails', async () => {
    const p = trackRequest(true, () => Promise.reject(new Error('no')))
    await expect(p).rejects.toThrow('no')
    expect(read().waiting).toBe(0)
    expect(read().saving).toBe(false)
  })

  it('tracks photo uploads and slow photos', () => {
    setUploadProgress({ done: 3, total: 22 })
    expect(read().upload).toEqual({ done: 3, total: 22 })
    reportPhotoTime(9000)
    expect(read().slow).toBe(true)
    setUploadProgress(null)
    expect(read().upload).toBeNull()
  })
})
