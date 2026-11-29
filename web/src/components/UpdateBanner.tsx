import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { t } from '../lib/i18n'

const CHECK_EVERY_MS = 30 * 60 * 1000

/**
 * When a new version of TwoGether has been deployed, shows a banner with an Update button
 * that switches to it straight away. Checks for new versions every 30 minutes while the app
 * is open, and whenever the app comes back to the foreground (phones pause web apps).
 */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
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

  if (!needRefresh) return null
  return (
    <div className="update-banner" role="status">
      <span>✨ {t('A new version of TwoGether is ready')}</span>
      <button className="button small primary" onClick={() => updateServiceWorker(true)}>
        {t('Update')}
      </button>
      <button className="icon-button" onClick={() => setNeedRefresh(false)} aria-label={t('Later')}>
        ×
      </button>
    </div>
  )
}
