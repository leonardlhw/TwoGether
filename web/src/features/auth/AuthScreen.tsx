import { useEffect, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import type { SpaceState } from '../../lib/types'

/**
 * The first screen. What it offers depends on the server:
 * nobody yet → set up our space; one of us → join with the invite code (or sign in); both → sign in.
 */
export function AuthScreen() {
  const [state, setState] = useState<SpaceState | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [mode, setMode] = useState<'join' | 'signin'>('join')

  function load() {
    setLoadError(null)
    api.status().then(
      (r) => setState(r.state),
      (e: Error) => setLoadError(e.message),
    )
  }
  useEffect(load, [])

  return (
    <div className="auth">
      <div className="brand">
        <img src="/icon.svg" width={64} height={64} alt="" />
        <h1>TwoGether</h1>
        <p className="muted">Our private space to plan, spend, check in and decide together.</p>
      </div>

      {state === null ? (
        <div className="card">
          {loadError ? (
            <>
              <p>{loadError}</p>
              <button className="button" onClick={load}>
                Try again
              </button>
            </>
          ) : (
            <p className="muted">Loading…</p>
          )}
        </div>
      ) : state === 'NEW' ? (
        <SetUpForm />
      ) : state === 'WAITING_FOR_PARTNER' ? (
        <>
          <div className="segmented" role="tablist">
            <button role="tab" aria-selected={mode === 'join'} onClick={() => setMode('join')}>
              Join my partner
            </button>
            <button role="tab" aria-selected={mode === 'signin'} onClick={() => setMode('signin')}>
              Sign in
            </button>
          </div>
          {mode === 'join' ? <JoinForm /> : <SignInForm />}
        </>
      ) : (
        <SignInForm />
      )}
    </div>
  )
}

function SetUpForm() {
  const { busy, error, run } = useSubmit()
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [startDate, setStartDate] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    run(() => api.setUp({ displayName, username, password, startDate: startDate || null }))
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h2>Set up our space</h2>
      <p className="muted">You'll get an invite code for your partner. Only the two of you can ever join.</p>
      <Field label="Your name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={40} autoComplete="given-name" />
      <Field label="Username" value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} maxLength={40} autoComplete="username" autoCapitalize="none" hint="3 to 40 letters, numbers, dots, dashes or underscores" />
      <Field label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} maxLength={100} autoComplete="new-password" hint="At least 8 characters" />
      <Field label="The day we got together" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} hint="Optional. Used for the days-together counter and anniversaries." />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? 'Setting up…' : 'Create our space'}
      </button>
    </form>
  )
}

function JoinForm() {
  const { busy, error, run } = useSubmit()
  const [inviteCode, setInviteCode] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    run(() => api.join({ inviteCode, displayName, username, password }))
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h2>Join your partner</h2>
      <p className="muted">Enter the invite code your partner sent you.</p>
      <Field label="Invite code" value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toUpperCase())} required maxLength={20} autoCapitalize="characters" autoComplete="off" placeholder="ABCD-2345" className="code-input" />
      <Field label="Your name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={40} autoComplete="given-name" />
      <Field label="Username" value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} maxLength={40} autoComplete="username" autoCapitalize="none" />
      <Field label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} maxLength={100} autoComplete="new-password" hint="At least 8 characters" />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? 'Joining…' : 'Join our space'}
      </button>
    </form>
  )
}

function SignInForm() {
  const { busy, error, run } = useSubmit()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    run(() => api.signIn(username, password))
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h2>Welcome back</h2>
      <Field label="Username" value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" autoCapitalize="none" />
      <Field label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}
