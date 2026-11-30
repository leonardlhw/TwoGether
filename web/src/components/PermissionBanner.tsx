import { useEffect, useState } from 'react'
import { t } from '../lib/i18n'
import { enablePush, syncPush } from '../lib/pushSync'

const LATER_KEY = 'twogether.pushAskLater'

function askedLaterRecently(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(LATER_KEY) ?? 0) < 3 * 86_400_000
  } catch {
    return false
  }
}

/**
 * Notifications stay on after an update: every open quietly re-subscribes this phone. If the
 * phone forgot its permission (it needs a tap to ask again), a small banner offers one tap.
 */
export function PermissionBanner() {
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible') return
      syncPush().then((r) => setAsk(r === 'ask' && !askedLaterRecently()))
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])

  if (!ask) return null

  async function turnOn() {
    setBusy(true)
    try {
      await enablePush()
    } catch {
      // stays as it was: Settings → Notifications can try again
    } finally {
      setBusy(false)
      setAsk(false)
    }
  }

  function later() {
    try {
      localStorage.setItem(LATER_KEY, String(Date.now()))
    } catch {
      // asks again next open
    }
    setAsk(false)
  }

  return (
    <div className="permission-banner" role="alert">
      <span aria-hidden>🔔</span>
      <p>{t('Turn notifications back on so you don’t miss messages and reminders.')}</p>
      <button className="button primary small" onClick={turnOn} disabled={busy}>
        {t('Turn on')}
      </button>
      <button className="icon-button" onClick={later} aria-label={t('Later')}>
        ×
      </button>
    </div>
  )
}
