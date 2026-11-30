import { useEffect, useState, type FormEvent } from 'react'
import { WakingUp } from '../../components/WakingUp'
import { Field } from '../../components/Field'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useLang } from '../../lib/hooks'
import { setLang, t } from '../../lib/i18n'
import type { SpaceState } from '../../lib/types'

/**
 * The first screen. Many couples can use TwoGether, each in their own private space, so it
 * offers all three: sign in, join my partner with their invite code, or start a new space.
 */
export function AuthScreen() {
  const [state, setState] = useState<SpaceState | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [mode, setMode] = useState<'join' | 'signin' | 'new'>('signin')
  const lang = useLang()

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
      <div className="lang-switch">
        <button className="button small" onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>
          {lang === 'zh' ? 'English' : '中文'}
        </button>
      </div>
      <div className="brand">
        <img src="/icon.svg" width={64} height={64} alt="" />
        <h1>TwoGether</h1>
        <p className="muted">{t('Our private space to plan, spend, check in and decide together.')}</p>
      </div>

      {state === null ? (
        <div className="card">
          <WakingUp error={loadError} retry={load} />
        </div>
      ) : state === 'OPEN' ? (
        <>
          <div className="segmented" role="tablist">
            <button role="tab" aria-selected={mode === 'signin'} onClick={() => setMode('signin')}>
              {t('Sign in')}
            </button>
            <button role="tab" aria-selected={mode === 'join'} onClick={() => setMode('join')}>
              {t('Join')}
            </button>
            <button role="tab" aria-selected={mode === 'new'} onClick={() => setMode('new')}>
              {t('Create')}
            </button>
          </div>
          {mode === 'signin' ? <SignInForm /> : mode === 'join' ? <JoinForm /> : <SetUpForm />}
        </>
      ) : state === 'NEW' ? (
        <SetUpForm />
      ) : state === 'WAITING_FOR_PARTNER' ? (
        <>
          <div className="segmented" role="tablist">
            <button role="tab" aria-selected={mode === 'join'} onClick={() => setMode('join')}>
              {t('Join my partner')}
            </button>
            <button role="tab" aria-selected={mode === 'signin'} onClick={() => setMode('signin')}>
              {t('Sign in')}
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
      <h2>{t('Set up our space')}</h2>
      <p className="muted">{t("A private space just for the two of you. You'll get an invite code for your partner; nobody else can ever join or see it.")}</p>
      <Field label={t('Full name')} value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={40} autoComplete="name" hint={t('You can add a short display name later in Settings.')} />
      <Field label={t('Username')} value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} maxLength={40} autoComplete="username" autoCapitalize="none" hint={t('3 to 40 letters, numbers, dots, dashes or underscores')} />
      <Field label={t('Password')} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} maxLength={100} autoComplete="new-password" hint={t('At least 8 characters')} />
      <Field label={t('The day we got together')} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} hint={t('Optional. Used for the days-together counter and anniversaries.')} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? t('Setting up…') : t('Create our space')}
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
      <h2>{t('Join your partner')}</h2>
      <p className="muted">{t('Enter the invite code your partner sent you.')}</p>
      <Field label={t('Invite code')} value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toUpperCase())} required maxLength={20} autoCapitalize="characters" autoComplete="off" placeholder="ABCD-2345" className="code-input" />
      <Field label={t('Full name')} value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={40} autoComplete="name" hint={t('You can add a short display name later in Settings.')} />
      <Field label={t('Username')} value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} maxLength={40} autoComplete="username" autoCapitalize="none" />
      <Field label={t('Password')} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} maxLength={100} autoComplete="new-password" hint={t('At least 8 characters')} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? t('Joining…') : t('Join our space')}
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
      <h2>{t('Welcome back')}</h2>
      <Field label={t('Username')} value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" autoCapitalize="none" />
      <Field label={t('Password')} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? t('Signing in…') : t('Sign in')}
      </button>
    </form>
  )
}
