import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../lib/api'
import { haptic } from '../lib/motion'
import { t } from '../lib/i18n'
import { checkPasscode, MAX_TRIES, markUnlocked, needsUnlock, triesState, usePasscode, WAIT_SECONDS } from '../lib/passcode'

/**
 * The passcode screen over the whole app: when it opens, and when I come back to it after it was away
 * longer than I chose. With "every time", it locks as soon as the app goes to the background, so
 * the phone's app switcher only ever shows the lock.
 */
export function AppLock() {
  const setting = usePasscode()
  const [locked, setLocked] = useState(() => needsUnlock(setting))
  useEffect(() => {
    if (!setting) return
    const onChange = () => {
      if (document.visibilityState === 'hidden') {
        markUnlocked()
        if (setting.after === 0) setLocked(true)
      } else if (needsUnlock(setting)) setLocked(true)
    }
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [setting])
  if (!setting || !locked) return null
  return createPortal(<LockScreen onUnlock={() => setLocked(false)} />, document.body)
}

function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [shake, setShake] = useState(0)
  const [checking, setChecking] = useState(false)
  const [now, setNow] = useState(Date.now())
  const waitUntil = triesState().waitUntil
  const waiting = waitUntil > now
  useEffect(() => {
    if (!waiting) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [waiting])

  async function press(digit: string) {
    if (checking || waiting || code.length >= 4) return
    haptic(8)
    const next = code + digit
    setCode(next)
    if (next.length < 4) return
    setChecking(true)
    const result = await checkPasscode(next)
    setChecking(false)
    if (result === 'ok') return onUnlock()
    haptic(40)
    setShake((s) => s + 1)
    setCode('')
    if (result === 'wait') {
      setNow(Date.now())
      setMessage('')
    } else setMessage(t('Wrong passcode. {n} tries left.', { n: MAX_TRIES - triesState().count }))
  }

  async function forgot() {
    if (!window.confirm(t('Forgot your passcode? You’ll be signed out on this phone. Sign in again with your password to get back in (the passcode is removed).'))) return
    await api.signOut().catch(() => undefined)
  }

  // A keyboard works too (iPad with a keyboard, or a computer).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) void press(e.key)
      else if (e.key === 'Backspace') setCode((c) => c.slice(0, -1))
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  const left = Math.max(0, Math.ceil((waitUntil - now) / 1000))
  return (
    <div className="app-lock" role="dialog" aria-modal="true" aria-label={t('Enter your passcode')}>
      <div className="app-lock-inner">
        <span className="app-lock-icon" aria-hidden>
          🔐
        </span>
        <p className="app-lock-title">{t('Enter your passcode')}</p>
        <div key={shake} className={shake ? 'pin-dots shake' : 'pin-dots'} aria-label={t('{n} of 4 digits', { n: code.length })}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={i < code.length ? 'pin-dot on' : 'pin-dot'} />
          ))}
        </div>
        <p className="app-lock-message" aria-live="polite">
          {waiting ? t('Too many tries. Wait {n} s.', { n: left || WAIT_SECONDS }) : message}
        </p>
        <div className="pin-pad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button key={d} type="button" onClick={() => press(d)} disabled={waiting}>
              {d}
            </button>
          ))}
          <span />
          <button type="button" onClick={() => press('0')} disabled={waiting}>
            0
          </button>
          <button type="button" className="pin-back" onClick={() => setCode((c) => c.slice(0, -1))} aria-label={t('Delete a digit')}>
            ⌫
          </button>
        </div>
        <button type="button" className="link-button app-lock-forgot" onClick={forgot}>
          {t('Forgot passcode?')}
        </button>
      </div>
    </div>
  )
}
