import { useEffect } from 'react'
import { AuthScreen } from './features/auth/AuthScreen'
import { Shell } from './features/Shell'
import { useSpace, useToken } from './lib/hooks'
import { startLive, stopLive } from './lib/live'

export function App() {
  const token = useToken()
  // Keyed by token so signing in as someone else starts fresh.
  return token ? <SignedIn key={token} /> : <AuthScreen />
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
              Try again
            </button>
          </>
        ) : (
          <p className="muted">Loading…</p>
        )}
      </div>
    )
  }
  return <Shell space={space} />
}
