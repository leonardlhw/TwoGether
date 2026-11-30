import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { t } from '../lib/i18n'
import { fetchChangelog, type ChangeEntry } from '../lib/changelog'
import { ChangeNotes } from './ChangeNotes'

const CHECK_EVERY_MS = 30 * 60 * 1000

/**
 * When a new version of TwoGether has been deployed, covers the app with an "Update now"
 * screen: both of us always run the same version, so nothing breaks between old and new. Checks for new versions every 30 minutes while the app
 * is open, and whenever the app comes back to the foreground (phones pause web apps).
 */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (navigator.onLine) registration.update().catch(() => {})
      }
      setInterval(check, CHECK_EVERY_MS)
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    },
  })

  // A new version stays ready across reloads, so the banner never needs to show twice.
  useEffect(() => {
    if (needRefresh) navigator.vibrate?.(30)
  }, [needRefresh])

  const [updating, setUpdating] = useState(false)
  // What this update brings, read from the server (this screen runs the old version's code).
  const [notes, setNotes] = useState<ChangeEntry | null>(null)
  useEffect(() => {
    if (needRefresh) fetchChangelog().then((list) => setNotes(list[0] ?? null))
  }, [needRefresh])

  function update() {
    setUpdating(true)
    updateServiceWorker(true)
    // If the switch doesn't reload the page by itself, do it.
    setTimeout(() => location.reload(), 4000)
  }

  if (!needRefresh) return null
  return (
    <div className="update-gate" role="alertdialog" aria-modal="true" aria-labelledby="update-title">
      <div className="update-card">
        <span className="update-emoji" aria-hidden>✨</span>
        <h2 id="update-title">{t('A new version of TwoGether is ready')}</h2>
        {notes ? <ChangeNotes entry={notes} /> : <p className="muted">{t('Please update to keep using the app. It only takes a second.')}</p>}
        <button className="button primary big" onClick={update} disabled={updating}>
          {updating ? t('Updating…') : t('Update now')}
        </button>
      </div>
    </div>
  )
}
