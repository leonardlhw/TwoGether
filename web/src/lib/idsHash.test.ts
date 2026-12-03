import { describe, expect, it } from 'vitest'
import { idsHash } from './api'

describe('idsHash', () => {
  it('matches the server’s fingerprint for the same ids in the same order', () => {
    // The same value is checked in the server's ItemsQueryHashTest.
    expect(idsHash(['3f2b8c1e-0000-4000-8000-000000000001', '3f2b8c1e-0000-4000-8000-000000000002'])).toBe('70b4e0b8')
    expect(idsHash([])).toBe('811c9dc5')
  })
  it('changes when the order or the ids change', () => {
    const a = '3f2b8c1e-0000-4000-8000-000000000001'
    const b = '3f2b8c1e-0000-4000-8000-000000000002'
    expect(idsHash([a, b])).not.toBe(idsHash([b, a]))
    expect(idsHash([a])).not.toBe(idsHash([a, b]))
  })
})
