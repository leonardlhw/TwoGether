import { useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useLiveStatus } from '../../lib/hooks'
import type { Space } from '../../lib/types'

export function MoreScreen({ space }: { space: Space }) {
  const me = space.members.find((m) => m.id === space.me)!
  const partner = space.members.find((m) => m.id !== space.me)

  return (
    <>
      <SpaceForm space={space} />
      <ProfileForm displayName={me.displayName} birthday={me.birthday} />
      {!partner && space.inviteCode && (
        <section className="card">
          <h2>Invite code</h2>
          <p className="invite-code">{`${space.inviteCode.slice(0, 4)}-${space.inviteCode.slice(4)}`}</p>
          <p className="muted small">Your partner chooses "Join my partner" and enters this code.</p>
        </section>
      )}
      <DataAndAccount partnerName={partner?.displayName} />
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
      <h2>Our space</h2>
      <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
      <Field label="The day we got together" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
      {error && <p className="error">{error}</p>}
      <button className="button primary" disabled={busy}>
        {saved ? 'Saved ✓' : busy ? 'Saving…' : 'Save'}
      </button>
    </form>
  )
}

function ProfileForm(props: { displayName: string; birthday: string | null }) {
  const [displayName, setDisplayName] = useState(props.displayName)
  const [birthday, setBirthday] = useState(props.birthday ?? '')
  const [saved, setSaved] = useState(false)
  const { busy, error, run } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    if (await run(() => api.updateMe(displayName, birthday || null))) {
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    }
  }

  return (
    <form className="card form" onSubmit={save}>
      <h2>Me</h2>
      <Field label="My name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={40} />
      <Field label="My birthday" type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} hint="Shows up in Coming up for both of us" />
      {error && <p className="error">{error}</p>}
      <button className="button primary" disabled={busy}>
        {saved ? 'Saved ✓' : busy ? 'Saving…' : 'Save'}
      </button>
    </form>
  )
}

function DataAndAccount({ partnerName }: { partnerName?: string }) {
  const live = useLiveStatus()
  const { busy, error, run } = useSubmit()

  async function exportData() {
    await run(async () => {
      const data = await api.exportData()
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `twogether-${new Date().toISOString().slice(0, 10)}.json`
      link.click()
      URL.revokeObjectURL(url)
    })
  }

  function leave() {
    const who = partnerName ? `${partnerName} keeps their own things and gets a new invite code.` : 'Our space will be reset.'
    if (window.confirm(`Leave our space? Your account and everything you added will be deleted for good. ${who}`)) {
      run(api.leave)
    }
  }

  return (
    <section className="card form">
      <h2>Data and account</h2>
      <p className="muted small">
        Live updates: {live === 'live' ? 'connected' : live === 'connecting' ? 'connecting…' : 'offline, reconnecting when possible'}
      </p>
      <button className="button" onClick={exportData} disabled={busy}>
        Export everything I can see
      </button>
      <button className="button" onClick={() => run(api.signOut)} disabled={busy}>
        Sign out
      </button>
      <button className="button danger" onClick={leave} disabled={busy}>
        Leave our space
      </button>
      {error && <p className="error">{error}</p>}
    </section>
  )
}
