import { useEffect, useState } from 'react'
import { t } from '../lib/i18n'
import { useNetState } from '../lib/netStatus'
import { useNetworkOnline } from '../lib/outbox'
import { isBackground, usePending } from '../lib/pending'

/** How long the full "no connection" note shows before it shrinks. */
const OFFLINE_FULL_MS = 6000

/**
 * A small bar at the top of every screen saying what's happening over the network, so the app never
 * looks frozen: photos uploading (3 of 22, with a bar), a save that's taking a moment, a weak
 * connection, or no connection at all. Mounted once, in App.
 */
export function NetStatus() {
  const net = useNetState()
  const online = useNetworkOnline()
  const waiting = usePending().filter((o) => !isBackground(o)).length
  // No connection is said in full for a few seconds, then shrinks to a small pill above the bottom bar
  // (it can last a while, and shouldn't sit on top of the screen the whole time).
  const [shrunk, setShrunk] = useState(false)
  useEffect(() => {
    setShrunk(false)
    if (online) return
    const timer = setTimeout(() => setShrunk(true), OFFLINE_FULL_MS)
    return () => clearTimeout(timer)
  }, [online])

  let icon: string
  let text: string
  let note: string | null = null
  /** 0–1 for a real bar; null for a moving one (we don't know how long it takes). */
  let bar: number | null | undefined
  let tone = ''

  if (net.upload) {
    const { done, total } = net.upload
    icon = '📤'
    text = total > 1 ? t('Uploading photos {done} of {total}', { done: Math.min(done + 1, total), total }) : t('Uploading photo…')
    bar = total ? done / total : 0
    if (!online) note = t('No connection. Waiting for it to come back…')
    else if (net.slow) note = t('Weak connection, this may take a while')
  } else if (!online) {
    icon = '📡'
    text = t('No internet connection')
    if (shrunk) {
      return (
        <div className="net-status offline shrunk" role="status">
          <span aria-hidden>📡</span> {text}
          {waiting > 0 && <span className="net-status-count">{waiting}</span>}
        </div>
      )
    }
    note = waiting ? t('{n} change(s) saved on this phone, sent when you’re back online', { n: waiting }) : t('What you add is sent when you’re back online. Photos need a connection.')
    tone = 'offline'
  } else if (net.saving) {
    icon = '💾'
    text = t('Saving…')
    bar = null
    if (net.slow) note = t('Weak connection, this may take a while')
  } else if (net.slow && net.waiting > 0) {
    icon = '🐢'
    text = t('Weak connection, loading slowly…')
    bar = null
    tone = 'slow'
  } else {
    return null
  }

  return (
    <div className={`net-status ${tone}`} role="status" aria-live="polite">
      <div className="net-status-line">
        <span aria-hidden>{icon}</span>
        <span className="net-status-text">{text}</span>
      </div>
      {note && <p className="net-status-note">{note}</p>}
      {bar !== undefined && (
        <div className="net-bar" aria-hidden>
          <div className={bar === null ? 'net-bar-fill moving' : 'net-bar-fill'} style={bar === null ? undefined : { width: `${Math.max(4, bar * 100)}%` }} />
        </div>
      )}
    </div>
  )
}
