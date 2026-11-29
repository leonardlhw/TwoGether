import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../../lib/api'
import { usePresence } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { onRelay, sendRelay } from '../../lib/live'
import { haptic } from '../../lib/motion'
import type { NudgeData, Space } from '../../lib/types'

/** While held, the touch is re-sent this often; the other phone lets go if it hears nothing for longer. */
const BEAT_MS = 700
const LOST_MS = 1600

let holding = false
const holdListeners = new Set<() => void>()
function setHolding(v: boolean) {
  holding = v
  holdListeners.forEach((l) => l())
}

/** Hold the heart: my partner's screen ripples and buzzes, live. Both holding at once = 💞 together. */
export function LiveTouchCard({ space }: { space: Space }) {
  const partner = space.members.find((m) => m.id !== space.me)
  const { online } = usePresence(partner?.id)
  const [held, setHeld] = useState(false)
  const [ripples, setRipples] = useState<number[]>([])
  const [note, setNote] = useState<string | null>(null)
  const beat = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  const startedAt = useRef(0)
  const theirs = usePartnerTouch(partner?.id)

  useEffect(() => () => void stop(), []) // eslint-disable-line react-hooks/exhaustive-deps

  function start() {
    if (!partner) return
    setHeld(true)
    setHolding(true)
    startedAt.current = Date.now()
    haptic(20)
    const pulse = () => {
      sendRelay({ kind: 'touch', on: true })
      setRipples((r) => [...r.slice(-3), Date.now()])
      haptic(8)
    }
    pulse()
    beat.current = setInterval(pulse, BEAT_MS)
  }

  async function stop() {
    if (!beat.current) return
    clearInterval(beat.current)
    beat.current = undefined
    setHeld(false)
    setHolding(false)
    sendRelay({ kind: 'touch', on: false })
    // Not in the app right now: leave them a touch they'll get as a notification.
    if (partner && !online && Date.now() - startedAt.current > 300) {
      try {
        await api.addItem<NudgeData>('nudge', { text: `👆 ${t('Sent you a touch 💞')}`, to: partner.id })
        setNote(t('{name} isn’t in the app, so they’ll get it as a notification 💌', { name: partner.displayName }))
      } catch {
        setNote(null)
      }
      setTimeout(() => setNote(null), 3500)
    }
  }

  if (!partner) return null
  const together = held && theirs
  return (
    <section className={together ? 'card touch-card together' : theirs ? 'card touch-card theirs' : 'card touch-card'}>
      <button
        className={held ? 'touch-heart held' : 'touch-heart'}
        onPointerDown={(e) => {
          e.preventDefault()
          start()
        }}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onContextMenu={(e) => e.preventDefault()}
        aria-label={t('Hold to send {name} a live touch', { name: partner.displayName })}
      >
        {ripples.map((r) => (
          <span key={r} className="touch-ripple" aria-hidden />
        ))}
        <span className="touch-heart-icon" aria-hidden>
          {together ? '💞' : '💗'}
        </span>
      </button>
      <div className="touch-text">
        <strong>{together ? t('Together right now 💞') : theirs ? t('{name} is touching your screen', { name: partner.displayName }) : t('Live touch')}</strong>
        <span className="muted small">
          {note ??
            (held
              ? online
                ? t('{name} feels it now…', { name: partner.displayName })
                : t('Keep holding… they’ll get a notification')
              : t('Hold the heart. {name}’s screen ripples and buzzes.', { name: partner.displayName }))}
        </span>
      </div>
    </section>
  )
}

/** Is my partner holding their heart right now? */
function usePartnerTouch(partnerId: string | undefined) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    let lost: ReturnType<typeof setTimeout> | undefined
    const stop = onRelay((from, data) => {
      if (from !== partnerId || data.kind !== 'touch') return
      clearTimeout(lost)
      if (data.on) {
        setOn(true)
        lost = setTimeout(() => setOn(false), LOST_MS)
      } else setOn(false)
    })
    return () => {
      stop()
      clearTimeout(lost)
    }
  }, [partnerId])
  return on
}

/** On every screen: when my partner holds their heart, mine ripples and buzzes. */
export function TouchOverlay({ space }: { space: Space }) {
  const partner = space.members.find((m) => m.id !== space.me)
  const theirs = usePartnerTouch(partner?.id)
  const [, force] = useState(0)
  const [pulses, setPulses] = useState<number[]>([])

  useEffect(() => {
    const l = () => force((n) => n + 1)
    holdListeners.add(l)
    return () => {
      holdListeners.delete(l)
    }
  }, [])

  // Each heartbeat from them: a ripple and a buzz.
  useEffect(() => {
    if (!theirs) return
    const beat = () => {
      setPulses((p) => [...p.slice(-3), Date.now()])
      navigator.vibrate?.(holding ? [40, 60, 40] : 30)
    }
    beat()
    const id = setInterval(beat, BEAT_MS)
    return () => clearInterval(id)
  }, [theirs])

  if (!theirs || !partner) return null
  return createPortal(
    <div className={holding ? 'touch-overlay together' : 'touch-overlay'} aria-live="polite">
      {pulses.map((p) => (
        <span key={p} className="touch-overlay-ripple" aria-hidden />
      ))}
      <div className="touch-overlay-label">
        <span aria-hidden>{holding ? '💞' : '💗'}</span>
        {holding ? t('Together right now 💞') : t('{name} is touching your screen', { name: partner.displayName })}
      </div>
    </div>,
    document.body,
  )
}
