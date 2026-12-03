import { describe, expect, it } from 'vitest'
import { _hashOf, checkPasscode, forgetPasscode, isFourDigits, needsUnlock, setPasscode } from './passcode'

describe('passcode', () => {
  it('only takes 4 digits', () => {
    expect(isFourDigits('1234')).toBe(true)
    expect(isFourDigits('123')).toBe(false)
    expect(isFourDigits('12a4')).toBe(false)
  })

  it('keeps a salted hash, never the digits, and checks them', async () => {
    const a = await _hashOf('1234', 'salt-a')
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(a).not.toContain('1234')
    expect(await _hashOf('1234', 'salt-b')).not.toBe(a)
    await setPasscode('2580', 5)
    expect(await checkPasscode('2580')).toBe('ok')
    expect(await checkPasscode('0000')).toBe('wrong')
    forgetPasscode()
    expect(await checkPasscode('0000')).toBe('ok') // no passcode: nothing to check
  })

  it('asks again only after being away longer than chosen', () => {
    const s = { salt: '', hash: '', after: 5 }
    expect(needsUnlock(null)).toBe(false)
    expect(needsUnlock(s)).toBe(true) // never unlocked in this visit
  })
})
