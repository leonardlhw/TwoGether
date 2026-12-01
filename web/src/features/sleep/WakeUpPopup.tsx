import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import { popupSlot } from '../../lib/popupSlot'
import type { Space } from '../../lib/types'
import { goalOf, type BodyGoalData } from '../body/bodyLogic'
import { asleepNow, formatHours, type SleepData } from './sleepLogic'

const MIN = 60_000
/** Just started the timer and still on the phone: don't ask yet. */
const QUIET_FOR = 10 * MIN
/** "Going back to sleep": don't ask again for a while. */
const SNOOZE = 2 * 60 * MIN
const SNOOZE_KEY = 'twogether.wakeSnooze'

function snoozedUntil(): number {
  try {
    return Number(localStorage.getItem(SNOOZE_KEY)) || 0
  } catch {
    return 0
  }
}
function snooze(ms: number) {
  try {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + ms))
  } catch {
    // asks again next time, at worst
  }
}

/** "13:05" for a time input, in this phone's time. */
function clockOf(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/**
 * My sleep timer is running and I open the app: am I up? It says how long I slept (and if that's a
 * short night), and lets me end it, start again ("not asleep yet"), keep sleeping, or say when I
 * really woke up.
 */
export function WakeUpPopup({ space }: { space: Space }) {
  const sleeps = useItems<SleepData>('sleep')
  const goals = useItems<BodyGoalData>('body_goal')
  const [now, setNow] = useState(Date.now())
  const [hidden, setHidden] = useState(false)
  const [picking, setPicking] = useState(false)
  const [wokeAt, setWokeAt] = useState('')
  const { busy, error, run } = useSubmit()

  // Coming back to the app counts as "opening it": look again.
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === 'visible') {
        setNow(Date.now())
        setHidden(false)
      }
    }
    document.addEventListener('visibilitychange', look)
    window.addEventListener('focus', look)
    return () => {
      document.removeEventListener('visibilitychange', look)
      window.removeEventListener('focus', look)
    }
  }, [])

  const mine = asleepNow([...(sleeps.data ?? [])].reverse(), space.me, now)
  if (!mine || hidden) return null
  const started = new Date(mine.data.start).getTime()
  const elapsed = now - started
  if (elapsed < QUIET_FOR || snoozedUntil() > now) return null

  const hours = elapsed / (60 * MIN)
  const goal = goalOf(goals.data, space.me).sleepHours ?? 8
  const notYet = hours < 3
  const short = !notYet && hours < goal - 1.5
  const slept = formatHours(hours)

  function done() {
    setHidden(true)
    setPicking(false)
    sleeps.reload()
  }

  async function awake(at: Date, el?: Element | null) {
    if (await run(() => api.updateItem<SleepData>(mine!.id, { ...mine!.data, end: at.toISOString() }))) {
      celebrate(short ? ['☕', '💛'] : ['☀️', '🌤️', '✨'], el ?? null, 16)
      done()
    }
  }
  async function restart() {
    if (await run(() => api.updateItem<SleepData>(mine!.id, { ...mine!.data, start: new Date().toISOString() }))) done()
  }
  function keepSleeping() {
    snooze(SNOOZE)
    setHidden(true)
  }
  function earlier() {
    const [h, m] = wokeAt.split(':').map(Number)
    if (Number.isNaN(h)) return
    const at = new Date()
    at.setHours(h, m, 0, 0)
    if (at.getTime() > Date.now()) at.setDate(at.getDate() - 1)
    if (at.getTime() <= started) return
    awake(at)
  }

  const icon = notYet ? '🌙' : short ? '😵' : '☀️'
  const title = notYet ? t('Still awake?') : short ? t('Good morning… only {time} of sleep', { time: slept }) : t('Good morning! You slept {time}', { time: slept })
  const note = notYet
    ? t('Your sleep timer has been running for {time}.', { time: slept })
    : short
      ? t('That’s a short night. Take it easy today 💛')
      : t('Hope you slept well 💕')

  const wakeBtn = (
    <button className={notYet ? 'button' : 'button primary'} onClick={(e) => awake(new Date(), e.currentTarget)} disabled={busy}>
      ☀️ {t('I’m awake')}
    </button>
  )
  const notYetBtn = (
    <button className={notYet ? 'button primary' : 'button'} onClick={restart} disabled={busy}>
      🌙 {t('Not asleep yet, start again from now')}
    </button>
  )

  return createPortal(
    <div className="sheet-backdrop ask-popup-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className={['ask-popup', 'wake-popup', notYet ? 'night' : short ? 'short' : 'morning'].join(' ')}>
        <div className="wake-icon" aria-hidden>
          {icon}
        </div>
        <h2>{title}</h2>
        <p className="muted">{note}</p>
        {!picking ? (
          <div className="ask-popup-actions">
            {notYet ? (
              <>
                {notYetBtn}
                {wakeBtn}
              </>
            ) : (
              <>
                {wakeBtn}
                {notYetBtn}
              </>
            )}
            <button className="button" onClick={keepSleeping} disabled={busy}>
              😴 {t('Going back to sleep')}
            </button>
            {!notYet && (
              <button
                className="link-button small"
                onClick={() => {
                  setWokeAt(clockOf(new Date(Math.max(started + 30 * MIN, now - 60 * MIN))))
                  setPicking(true)
                }}
              >
                🕰️ {t('I woke up earlier…')}
              </button>
            )}
          </div>
        ) : (
          <div className="ask-popup-actions">
            <label className="field">
              <span className="field-label">{t('I woke up at')}</span>
              <input className="input" type="time" value={wokeAt} onChange={(e) => setWokeAt(e.target.value)} />
            </label>
            <button className="button primary" onClick={earlier} disabled={busy || !wokeAt}>
              {t('Save')}
            </button>
            <button className="link-button small" onClick={() => setPicking(false)}>
              {t('Back')}
            </button>
          </div>
        )}
        {error && <p className="error">{error}</p>}
      </div>
    </div>,
    popupSlot('wake'),
  )
}
