import { todayISO } from '../../lib/dates'
import { useState, type FormEvent } from 'react'
import { WhatsNewButton } from '../../components/WhatsNew'
import { Field } from '../../components/Field'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useLang, useLiveStatus } from '../../lib/hooks'
import { setLang, t } from '../../lib/i18n'
import { Segmented } from '../../components/Segmented'
import { AppearanceCard } from './AppearanceCard'
import { AppIconCard } from './AppIconCard'
import { NotificationsCard } from './NotificationsCard'
import { ShareToChatCard } from './ShareToChatCard'
import { PasscodeCard } from './PasscodeCard'
import { InviteExpiry } from './InviteExpiry'
import { fullNameOf, type Space } from '../../lib/types'

export function MoreScreen({ space }: { space: Space }) {
  const me = space.members.find((m) => m.id === space.me)!
  const partner = space.members.find((m) => m.id !== space.me)

  const lang = useLang()
  return (
    <>
      <section className="card form">
        <h2>Language · 语言</h2>
        <Segmented label="Language" value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'zh', label: '中文' }]} />
      </section>
      <AppearanceCard />
      <AppIconCard me={space.me} />
      <NotificationsCard me={space.me} />
      <ShareToChatCard me={space.me} />
      <PasscodeCard />
      <SpaceForm space={space} />
      <ProfileForm fullName={fullNameOf(me)} nickname={me.nickname ?? ''} birthday={me.birthday} gender={me.gender ?? ''} username={space.myUsername ?? null} />
      {!partner && space.inviteCode && (
        <section className="card">
          <h2>{t('Invite code')}</h2>
          <p className="invite-code">{`${space.inviteCode.slice(0, 4)}-${space.inviteCode.slice(4)}`}</p>
          <p className="muted small">{t('Your partner chooses "Join my partner" and enters this code.')}</p>
          <InviteExpiry space={space} />
        </section>
      )}
      <PasswordForm />
      <DataAndAccount space={space} partnerName={partner ? fullNameOf(partner) : undefined} />
    </>
  )
}

function SpaceForm({ space }: { space: Space }) {
  const [name, setName] = useState(space.name)
  const [startDate, setStartDate] = useState(space.startDate ?? '')
  const [saved, setSaved] = useState(false)
  const { busy, error, run } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    if (await run(() => api.updateSpace(name, startDate || null))) {
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    }
  }

  return (
    <form className="card form" onSubmit={save}>
      <h2>{t('Our space')}</h2>
      <Field label={t('Name')} value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
      <Field label={t('The day we got together')} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
      {error && <p className="error">{error}</p>}
      <button className="button primary" disabled={busy}>
        {saved ? t('Saved ✓') : busy ? t('Saving…') : t('Save')}
      </button>
    </form>
  )
}

function ProfileForm(props: { fullName: string; nickname: string; birthday: string | null; gender: string; username: string | null }) {
  const [fullName, setFullName] = useState(props.fullName)
  const [gender, setGender] = useState(props.gender)
  const [nickname, setNickname] = useState(props.nickname)
  const firstName = fullName.trim().split(/\s+/)[0] ?? ''
  const [birthday, setBirthday] = useState(props.birthday ?? '')
  const [saved, setSaved] = useState(false)
  const { busy, error, run } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    if (await run(() => api.updateMe(fullName.trim(), nickname.trim(), birthday || null, gender))) {
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    }
  }

  return (
    <form className="card form" onSubmit={save}>
      <h2>{t('Me')}</h2>
      {props.username && (
        <div className="field">
          <span className="field-label">{t('Username')}</span>
          <p className="username-line">
            <span>@{props.username}</span>
          </p>
          <span className="field-hint">{t('You sign in with this. It can’t be changed.')}</span>
        </div>
      )}
      <Field
        label={t('Full name')}
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        required
        maxLength={40}
        hint={t('Used when it matters: Kiss & make up (emergency) and leaving our space.')}
      />
      <Field
        label={t('Display name')}
        value={nickname}
        onChange={(e) => setNickname(e.target.value)}
        maxLength={20}
        placeholder={firstName}
        hint={t('Short name shown everywhere else: chat, Us, notifications. Leave empty to use “{name}”.', { name: firstName })}
      />
      <div className="field">
        <span className="field-label">{t('Gender')}</span>
        <div className="chips" role="radiogroup" aria-label={t('Gender')}>
          {[
            { v: 'male', label: `👨 ${t('Male')}` },
            { v: 'female', label: `👩 ${t('Female')}` },
            { v: 'other', label: `🌈 ${t('Other')}` },
            { v: '', label: t('Prefer not to say') },
          ].map((g) => (
            <button key={g.v} type="button" role="radio" aria-checked={gender === g.v} className={gender === g.v ? 'chip selected' : 'chip'} onClick={() => setGender(g.v)}>
              {g.label}
            </button>
          ))}
        </div>
      </div>
      <Field label={t('My birthday')} type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} hint={t('Shows up in Coming up for both of us')} />
      {error && <p className="error">{error}</p>}
      <button className="button primary" disabled={busy}>
        {saved ? t('Saved ✓') : busy ? t('Saving…') : t('Save')}
      </button>
    </form>
  )
}

function PasswordForm() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [done, setDone] = useState(false)
  const { busy, error, run } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    if (await run(() => api.changePassword(current, next))) {
      setCurrent('')
      setNext('')
      setDone(true)
    }
  }

  return (
    <form className="card form" onSubmit={save}>
      <h2>{t('Password')}</h2>
      <Field id="current-password" label={t('Current password')} type="password" value={current} onChange={(e) => { setCurrent(e.target.value); setDone(false) }} required autoComplete="current-password" maxLength={100} />
      <Field id="new-password" label={t('New password')} type="password" value={next} onChange={(e) => { setNext(e.target.value); setDone(false) }} required minLength={8} autoComplete="new-password" maxLength={100} hint={t('At least 8 characters. A few words together is strong and easy to remember.')} />
      {error && <p className="error">{error}</p>}
      {done && <p className="success small">{t('Password changed ✓ Your other phones and browsers were signed out.')}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? t('Saving…') : t('Change password')}
      </button>
    </form>
  )
}

function DataAndAccount({ space, partnerName }: { space: Space; partnerName?: string }) {
  const live = useLiveStatus()
  const { busy, error, run } = useSubmit()
  const [signedOutOthers, setSignedOutOthers] = useState(false)

  async function exportData() {
    await run(async () => {
      const data = await api.exportData()
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `twogether-${todayISO()}.json`
      link.click()
      URL.revokeObjectURL(url)
    })
  }

  const asked = space.leaveRequest
  const iAsked = asked?.by === space.me

  function leave() {
    if (!partnerName) {
      if (window.confirm(`${t('Leave our space? Your account and everything you added will be deleted for good.')} ${t('Our space will be reset.')}`)) run(api.leave)
      return
    }
    // With a partner, leaving needs their OK.
    if (window.confirm(t('Ask {name} to let you leave? They will get a notification and must approve.', { name: partnerName }))) {
      run(api.requestLeave)
    }
  }

  return (
    <section className="card form">
      <h2>{t('Data and account')}</h2>
      <p className="muted small">
        {live === 'live' ? t('Live updates: connected') : live === 'connecting' ? t('Live updates: connecting…') : t('Live updates: offline, reconnecting when possible')}
      </p>
      <button className="button" onClick={exportData} disabled={busy}>
        {t('Export everything I can see')}
      </button>
      <button className="button" onClick={() => run(api.signOut)} disabled={busy}>
        {t('Sign out')}
      </button>
      <button
        className="button"
        onClick={() => window.confirm(t('Sign out on every other phone and browser? This one stays signed in.')) && run(async () => {
          await api.signOutEverywhere()
          setSignedOutOthers(true)
        })}
        disabled={busy}
      >
        {signedOutOthers ? t('Other devices signed out ✓') : t('Sign out on other devices')}
      </button>
      {iAsked ? (
        <div className="leave-waiting">
          <p className="small">⏳ {t('Waiting for {name} to approve your request to leave.', { name: partnerName ?? '' })}</p>
          <button className="button" onClick={() => run(api.cancelLeave)} disabled={busy}>
            {t('Call it off, I am staying')}
          </button>
        </div>
      ) : asked ? (
        <p className="muted small">{t('{name} asked to leave. Answer at the top of the screen.', { name: partnerName ?? '' })}</p>
      ) : (
        <button className="button danger" onClick={leave} disabled={busy}>
          {partnerName ? t('Ask to leave our space') : t('Leave our space')}
        </button>
      )}
      {error && <p className="error">{error}</p>}
      <WhatsNewButton />
      <p className="muted small version">{t('Version')} {__APP_VERSION__}</p>
    </section>
  )
}
