import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../../lib/api'
import { getLang, t } from '../../lib/i18n'
import { canSpeak, minutesText, speak, stepTimers, stopSpeaking } from './cookHelpers'
import { showIng } from './kitchenActions'
import { hasIng, type DishIng, type Have, type TimerData } from './kitchenLogic'

interface Running {
  id: string
  label: string
  endsAt: number
  /** The server copy (so both phones get told), once saved. */
  itemId?: string
  rang?: boolean
}

const QUICK = [1, 3, 5, 10, 15, 20, 30]

/**
 * Cooking, full screen: big steps one at a time (easy with wet hands), the screen stays on, and
 * timers that ring here and notify both phones when they're up.
 */
export function CookMode(props: {
  name: string
  ings: DishIng[]
  steps: string[]
  tips?: string[]
  have: Have
  /** Open at this step, and optionally start a timer for it (from a step's ⏱ in the recipe). */
  initial?: { at: number; timer?: number }
  onClose: () => void
  onDone: () => void
}) {
  const steps = props.steps
  const lang = getLang()
  // Step 0 is "get ready" (the ingredients); then one card per step.
  const [at, setAt] = useState(props.initial?.at ?? 0)
  // Read each step aloud (hands are busy); remembered for next time.
  const [reading, setReading] = useState(() => canSpeak && localStorage.getItem('twogether.cookRead') === '1')
  const [got, setGot] = useState<Set<number>>(new Set())
  const [timers, setTimers] = useState<Running[]>([])
  const [now, setNow] = useState(Date.now())
  const [ringing, setRinging] = useState<Running | null>(null)
  const last = steps.length
  const timersRef = useRef(timers)
  timersRef.current = timers

  // Keep the screen on while cooking.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null
    const nav = navigator as Navigator & {
      wakeLock?: {
        request: (t: 'screen') => Promise<{ release: () => Promise<void> }>
      }
    }
    const get = () =>
      nav.wakeLock
        ?.request('screen')
        .then((l) => (lock = l))
        .catch(() => {})
    void get()
    const again = () => document.visibilityState === 'visible' && void get()
    document.addEventListener('visibilitychange', again)
    return () => {
      document.removeEventListener('visibilitychange', again)
      void lock?.release().catch(() => {})
    }
  }, [])

  // Tick while timers run; ring the ones that are up.
  useEffect(() => {
    if (!timers.length) return
    const id = setInterval(() => {
      const n = Date.now()
      setNow(n)
      const up = timersRef.current.find((x) => !x.rang && x.endsAt <= n)
      if (up) {
        setTimers((list) => list.map((x) => (x.id === up.id ? { ...x, rang: true } : x)))
        setRinging(up)
        ring()
      }
    }, 500)
    return () => clearInterval(id)
  }, [timers.length])

  // Read the step out when it changes (if reading is on).
  useEffect(() => {
    if (reading) speak(textAt(at), lang)
  }, [at, reading])
  useEffect(() => () => stopSpeaking(), [])
  // Opened from a step's ⏱: start that timer straight away.
  const autoStarted = useRef(false)
  useEffect(() => {
    if (props.initial?.timer && !autoStarted.current) {
      autoStarted.current = true
      void start(props.initial.timer)
    }
  }, [])

  function textAt(i: number) {
    if (i === 0 || !last) return `${t('Get these ready')}: ${props.ings.map(showIng).join(lang === 'zh' ? '、' : ', ')}`
    return `${t('Step {n}', { n: i })}. ${steps[i - 1]}`
  }

  function toggleReading() {
    const next = !reading
    setReading(next)
    localStorage.setItem('twogether.cookRead', next ? '1' : '0')
    if (!next) stopSpeaking()
  }

  async function start(min: number) {
    const label = at > 0 ? t('Step {n}', { n: at }) : props.name
    const timer: Running = {
      id: Math.random().toString(36).slice(2),
      label,
      endsAt: Date.now() + min * 60_000,
    }
    setTimers((l) => [...l, timer])
    setNow(Date.now())
    try {
      const saved = await api.addItem<TimerData>('cook_timer', {
        label: `${props.name} · ${label}`,
        endsAt: new Date(timer.endsAt).toISOString(),
        dish: props.name,
      })
      setTimers((l) => l.map((x) => (x.id === timer.id ? { ...x, itemId: saved.id } : x)))
    } catch {
      // offline: it still rings here
    }
  }

  function stop(timer: Running) {
    setTimers((l) => l.filter((x) => x.id !== timer.id))
    if (timer.itemId && !timer.rang) void api.removeItem(timer.itemId).catch(() => {})
  }

  function close() {
    stopSpeaking()
    // Timers still running keep going on the server (both phones are told); finished ones are cleared here.
    props.onClose()
  }

  const left = (x: Running) => {
    const s = Math.max(0, Math.ceil((x.endsAt - now) / 1000))
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  }

  return createPortal(
    <div className="cook-mode" role="dialog" aria-modal="true" aria-label={props.name}>
      <header className="cook-head">
        <button type="button" className="icon-button" onClick={close} aria-label={t('Close')}>
          ✕
        </button>
        <div className="cook-title">
          <p className="eyebrow">🍳 {t('Cooking')}</p>
          <h2>{props.name}</h2>
        </div>
        {canSpeak ? (
          <button type="button" className={reading ? 'icon-button cook-read on' : 'icon-button cook-read'} onClick={toggleReading} aria-pressed={reading} aria-label={t('Read steps aloud')}>
            {reading ? '🔊' : '🔈'}
          </button>
        ) : (
          <span className="cook-count">{last ? `${Math.min(at, last)}/${last}` : ''}</span>
        )}
      </header>
      {last > 0 && (
        <div className="cook-progress" aria-hidden>
          <div style={{ width: `${(Math.min(at, last) / last) * 100}%` }} />
        </div>
      )}

      <main className="cook-body">
        {at === 0 || !last ? (
          <section className="cook-card">
            <p className="cook-step-label">{t('Get these ready')}</p>
            <ul className="cook-ings">
              {props.ings.map((ing, i) => (
                <li key={i}>
                  <button
                    type="button"
                    className={got.has(i) ? 'cook-ing got' : 'cook-ing'}
                    onClick={() =>
                      setGot((s) => {
                        const n = new Set(s)
                        if (n.has(i)) n.delete(i)
                        else n.add(i)
                        return n
                      })
                    }
                  >
                    <span className="cook-check">{got.has(i) ? '✓' : ''}</span>
                    <span>{showIng(ing)}</span>
                    {!hasIng(ing, props.have) && <span className="cook-missing">{t('not at home')}</span>}
                  </button>
                </li>
              ))}
            </ul>
            {props.tips && props.tips.length > 0 && (
              <ul className="kitchen-tips">
                {props.tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          <section className="cook-card step-card" key={at}>
            <p className="cook-step-label">{t('Step {n} of {total}', { n: at, total: last })}</p>
            <p className="cook-step-text" onClick={() => reading && speak(textAt(at), lang)}>
              {steps[at - 1]}
            </p>
            {stepTimers(steps[at - 1]).length > 0 && !timers.some((x) => !x.rang && x.label === t('Step {n}', { n: at })) && (
              <div className="cook-step-timers">
                {stepTimers(steps[at - 1]).map((m) => (
                  <button key={m} type="button" className="button cook-step-timer" onClick={() => void start(m)}>
                    ⏱ {t('Start {time} timer', { time: minutesText(m, lang) })}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        <section className="cook-timers">
          {timers.map((x) => (
            <div key={x.id} className={x.rang ? 'cook-timer up' : 'cook-timer'}>
              <span>⏱ {x.label}</span>
              <strong className="num">{x.rang ? t('Done!') : left(x)}</strong>
              <button type="button" className="icon-button" onClick={() => stop(x)} aria-label={t('Stop timer')}>
                ✕
              </button>
            </div>
          ))}
          <div className="cook-quick" role="group" aria-label={t('Start a timer')}>
            <span className="muted small">⏱</span>
            {QUICK.map((m) => (
              <button key={m} type="button" className="chip" onClick={() => void start(m)}>
                {t('{n} min', { n: m })}
              </button>
            ))}
          </div>
        </section>
      </main>

      <footer className="cook-foot">
        {last > 0 && at > 0 && (
          <button type="button" className="button big" onClick={() => setAt(at - 1)}>
            ← {t('Back')}
          </button>
        )}
        {last > 0 && at < last ? (
          <button type="button" className="button primary big" onClick={() => setAt(at + 1)}>
            {at === 0 ? t('Start') : t('Next')} →
          </button>
        ) : (
          <button type="button" className="button primary big" onClick={props.onDone}>
            🎉 {t('Done cooking')}
          </button>
        )}
      </footer>

      {ringing && (
        <div className="cook-ring" role="alertdialog" aria-label={t('Timer done')}>
          <div className="cook-ring-card">
            <p className="cook-ring-emoji">⏰</p>
            <h2>{t('Time’s up!')}</h2>
            <p>{ringing.label}</p>
            <button type="button" className="button primary big" onClick={() => setRinging(null)}>
              {t('OK')}
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}

/** A short chime and a buzz (where the phone allows it). */
function ring() {
  try {
    navigator.vibrate?.([300, 150, 300, 150, 600])
  } catch {
    // not supported
  }
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    ;[0, 0.35, 0.7].forEach((at) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = 880
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at)
      g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + at + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.3)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + at)
      o.stop(ctx.currentTime + at + 0.32)
    })
    setTimeout(() => void ctx.close(), 1500)
  } catch {
    // no sound
  }
}
