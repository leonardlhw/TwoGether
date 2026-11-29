import { useEffect, useRef, useState } from 'react'
import { t } from '../lib/i18n'

const SHOW_AFTER_MS = 1200
const GIVE_UP_MS = 120_000
const RETRY_MS = 2500

/**
 * Progress toward the server being awake. The free server sleeps when unused and takes about
 * a minute to start, so this eases toward 95% over roughly a minute and never claims 100%
 * until the app is actually loaded (when this screen goes away).
 */
export function wakeProgress(elapsedMs: number): number {
  return 95 * (1 - Math.exp(-elapsedMs / 22_000))
}

const STEPS: [number, string][] = [
  [0, 'Connecting…'],
  [4_000, 'Waking up the server ☕'],
  [15_000, 'Stretching and yawning 🥱'],
  [30_000, 'Almost awake…'],
  [50_000, 'Nearly there, thanks for waiting 💕'],
]
export const WAKE_STEPS = STEPS.map(([, s]) => s)

/**
 * Shown while the first request is loading. Quick loads just show nothing for a moment;
 * slow ones (the server waking up) get a progress bar. Errors while it wakes are retried
 * on their own; only after two minutes do we show the error and a Try again button.
 */
export function WakingUp({ error, retry }: { error: string | null; retry: () => void }) {
  const started = useRef(Date.now())
  const [now, setNow] = useState(Date.now())
  const elapsed = now - started.current
  const givenUp = !!error && elapsed > GIVE_UP_MS

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [])

  // While the server is still starting, a failed request just means "not yet": try again.
  useEffect(() => {
    if (!error || givenUp) return
    const id = setInterval(retry, RETRY_MS)
    return () => clearInterval(id)
  }, [error, givenUp, retry])

  if (givenUp) {
    return (
      <div className="waking">
        <p>{error}</p>
        <button
          className="button"
          onClick={() => {
            started.current = Date.now()
            setNow(Date.now())
            retry()
          }}
        >
          {t('Try again')}
        </button>
      </div>
    )
  }

  if (elapsed < SHOW_AFTER_MS) return <div className="waking" aria-busy="true" />

  const pct = wakeProgress(elapsed)
  const step = [...STEPS].reverse().find(([at]) => elapsed >= at)![1]
  return (
    <div className="waking" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={t('Starting TwoGether')}>
      <span className="waking-emoji" aria-hidden>💞</span>
      <p className="waking-step">{t(step)}</p>
      <div className="progress waking-bar">
        <span style={{ width: `${pct}%` }} />
      </div>
      <p className="muted small waking-meta">
        <span>{Math.round(pct)}%</span>
        <span>{t('{n}s', { n: Math.floor(elapsed / 1000) })}</span>
      </p>
      <p className="muted small">{t('Our free server naps when nobody uses it. It takes about a minute to wake up.')}</p>
    </div>
  )
}
