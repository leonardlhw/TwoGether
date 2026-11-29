import { useEffect } from 'react'
import { UpdateBanner } from './components/UpdateBanner'
import { AuthScreen } from './features/auth/AuthScreen'
import { Shell } from './features/Shell'
import { useLang, useSpace, useToken } from './lib/hooks'
import { t } from './lib/i18n'
import { startLive, stopLive } from './lib/live'

export function App() {
  const token = useToken()
  const lang = useLang()
  // Keyed by token so signing in as someone else starts fresh, and by language so every text redraws.
  return (
    <>
      <UpdateBanner />
      {token ? <SignedIn key={token + lang} /> : <AuthScreen key={lang} />}
    </>
  )
}

function SignedIn() {
  useEffect(() => {
    startLive()
    return stopLive
  }, [])
  const { data: space, error, reload } = useSpace()

  if (!space) {
    return (
      <div className="center-screen">
        {error ? (
          <>
            <p>{error}</p>
            <button className="button" onClick={reload}>
              {t('Try again')}
            </button>
          </>
        ) : (
          <p className="muted">{t('Loading…')}</p>
        )}
      </div>
    )
  }
  return <Shell space={space} />
}
