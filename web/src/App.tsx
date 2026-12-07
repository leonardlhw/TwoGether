import { useEffect } from 'react'
import { UpdateBanner } from './components/UpdateBanner'
import { NetStatus } from './components/NetStatus'
import { AppLock } from './components/AppLock'
import { WakingUp } from './components/WakingUp'
import { AuthScreen } from './features/auth/AuthScreen'
import { Shell } from './features/Shell'
import { useLang, useSpace, useToken } from './lib/hooks'
import { startLive, stopLive } from './lib/live'

export function App() {
  const token = useToken()
  const lang = useLang()
  // Keyed by token so signing in as someone else starts fresh, and by language so every text redraws.
  return (
    <>
      <UpdateBanner />
      <NetStatus />
      {token ? <SignedIn key={token + lang} /> : <AuthScreen key={lang} />}
      {token && <AppLock />}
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
        <WakingUp error={error} retry={reload} />
      </div>
    )
  }
  return <Shell space={space} />
}
