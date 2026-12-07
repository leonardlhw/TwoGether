import { describe, expect, it, vi } from 'vitest'

vi.mock('./api', () => {
  class ApiError extends Error {
    constructor(
      message: string,
      readonly status: number,
    ) {
      super(message)
    }
  }
  return { ApiError, api: {}, getToken: () => null }
})
vi.mock('./cache', () => ({ PHOTO_CACHE: 'test' }))

const { uploadAll } = await import('./photos')
const { ApiError } = await import('./api')

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const files = (n: number) => Array.from({ length: n }, (_, i) => new File([String(i)], `p${i}.jpg`))
const nameOf = async (b: Blob) => (await b.text()).padStart(2, '0')

describe('uploadAll', () => {
  it('keeps the picked order even when later photos finish first', async () => {
    const delays = [60, 5, 30, 1, 20, 2, 40]
    const { ids, failed } = await uploadAll(
      files(7),
      async (f) => f,
      async (b) => {
        const name = await nameOf(b)
        await wait(delays[Number(name)])
        return `id${name}`
      },
      () => {},
    )
    expect(failed).toBe(0)
    expect(ids).toEqual(['id00', 'id01', 'id02', 'id03', 'id04', 'id05', 'id06'])
  })

  it('never shrinks two photos at the same time, and sends at most 3 at once', async () => {
    let shrinking = 0
    let maxShrinking = 0
    let sending = 0
    let maxSending = 0
    await uploadAll(
      files(10),
      async (f) => {
        maxShrinking = Math.max(maxShrinking, ++shrinking)
        await wait(3)
        shrinking--
        return f
      },
      async () => {
        maxSending = Math.max(maxSending, ++sending)
        await wait(15)
        sending--
        return 'x'
      },
      () => {},
    )
    expect(maxShrinking).toBe(1)
    expect(maxSending).toBe(3)
  })

  it('counts failures, and which were from no connection, and keeps going', async () => {
    const done: number[] = []
    const { ids, failed, offline } = await uploadAll(
      files(5),
      async (f) => {
        if (f.name === 'p1.jpg') throw new Error('Could not read that photo')
        return f
      },
      async (b) => {
        const name = await nameOf(b)
        if (name === '03') throw new ApiError('no connection', 0)
        return `id${name}`
      },
      (n) => done.push(n),
    )
    expect(ids).toEqual(['id00', 'id02', 'id04'])
    expect(failed).toBe(2)
    expect(offline).toBe(1)
    expect(done).toEqual([1, 2, 3, 4, 5])
  })

  it('benchmark: 22 photos, one at a time vs 3 at once', async () => {
    // Scaled down 10×: 100 ms to shrink a photo, 1 s for a mobile network to take it.
    const shrink = async (f: File) => (await wait(10), f)
    const send = async () => (await wait(100), 'id')
    const time = async (atOnce: number) => {
      const t0 = performance.now()
      await uploadAll(files(22), shrink, send, () => {}, atOnce)
      return performance.now() - t0
    }
    const before = await time(1)
    const after = await time(3)
    console.log(`22 photos: one at a time ${before.toFixed(0)} ms, 3 at once ${after.toFixed(0)} ms (${(before / after).toFixed(1)}× faster)`)
    expect(after).toBeLessThan(before / 2)
  })
})
