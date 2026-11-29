import { useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { daysBetween, daysLeftLabel, formatDate, formatLongDate, timeAgo, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import type { CountdownData, Item, Member, MoodData, MoodLevel, NudgeData, Space } from '../../lib/types'
import { upcomingDates } from '../../lib/upcoming'
import type { Tab } from '../Shell'
import { latestMood, moodFor, MOODS, QUICK_REPLIES } from './moods'

export function UsScreen({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const today = todayISO()
  const me = space.members.find((m) => m.id === space.me)!
  const partner = space.members.find((m) => m.id !== space.me) ?? null
  const moods = useItems<MoodData>('mood', 30)
  const nudges = useItems<NudgeData>('nudge', 10)

  return (
    <>
      <TogetherCard space={space} today={today} goTo={goTo} />
      {!partner && space.inviteCode && <InviteCard code={space.inviteCode} />}
      {partner && <NudgeBanner nudges={nudges.data} me={me} partner={partner} />}

      <section className="mood-grid" aria-label="How we're feeling">
        <MyMood me={me} latest={latestMood(moods.data, me.id)} onSaved={moods.reload} />
        {partner && <PartnerMood partner={partner} latest={latestMood(moods.data, partner.id)} />}
      </section>

      <UpcomingCard space={space} today={today} />
    </>
  )
}

function TogetherCard({ space, today, goTo }: { space: Space; today: string; goTo: (tab: Tab) => void }) {
  if (!space.startDate) {
    return (
      <section className="card hero">
        <p className="muted">When did you two get together?</p>
        <button className="button" onClick={() => goTo('more')}>
          Add the date
        </button>
      </section>
    )
  }
  const days = daysBetween(space.startDate, today)
  return (
    <section className="card hero">
      {days > 0 ? (
        <>
          <p className="big-number">{days.toLocaleString()}</p>
          <p className="hero-label">days together</p>
        </>
      ) : (
        <p className="hero-label">{days === 0 ? 'Day one together' : 'Our story starts soon'}</p>
      )}
      <p className="muted small">since {formatLongDate(space.startDate)}</p>
    </section>
  )
}

function formatInvite(code: string) {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code
}

function InviteCard({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  const pretty = formatInvite(code)
  const message = `Join me on TwoGether: open ${location.origin}, choose "Join my partner" and enter ${pretty}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(pretty)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard needs https; the code is on screen to copy by hand.
    }
  }

  return (
    <section className="card invite">
      <h2>Invite your partner</h2>
      <p className="muted">Send them this code. They open TwoGether, choose "Join my partner" and enter it. After they join, nobody else can.</p>
      <p className="invite-code">{pretty}</p>
      <div className="row">
        <button className="button" onClick={copy}>
          {copied ? 'Copied' : 'Copy code'}
        </button>
        {'share' in navigator && (
          <button className="button primary" onClick={() => navigator.share({ text: message }).catch(() => {})}>
            Share
          </button>
        )}
      </div>
    </section>
  )
}

const SEEN_KEY = 'twogether.nudgeSeen'

function NudgeBanner({ nudges, me, partner }: { nudges: Item<NudgeData>[] | null; me: Member; partner: Member }) {
  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem(SEEN_KEY)
    } catch {
      return null
    }
  })
  const latest = nudges?.find((n) => n.data.to === me.id && n.owner === partner.id)
  const fresh = latest && Date.now() - new Date(latest.createdAt).getTime() < 48 * 3_600_000
  if (!latest || !fresh || latest.id === seen) return null

  function dismiss() {
    setSeen(latest!.id)
    try {
      localStorage.setItem(SEEN_KEY, latest!.id)
    } catch {
      // not important
    }
  }

  return (
    <section className="card nudge" role="status">
      <p>
        <strong>{partner.displayName}:</strong> {latest.data.text}
        <span className="muted small"> · {timeAgo(latest.createdAt)}</span>
      </p>
      <button className="icon-button" onClick={dismiss} aria-label="Dismiss">
        ×
      </button>
    </section>
  )
}

function MyMood({ me, latest, onSaved }: { me: Member; latest: Item<MoodData> | null; onSaved: () => void }) {
  const [editing, setEditing] = useState(false)
  const [level, setLevel] = useState<MoodLevel | null>(null)
  const [note, setNote] = useState('')
  const [isPrivate, setIsPrivate] = useState(false)
  const { busy, error, run } = useSubmit()
  const today = todayISO()
  const loggedToday = latest && todayISO(new Date(latest.createdAt)) === today
  const showPicker = editing || !loggedToday

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!level) return
    const data: MoodData = note.trim() ? { level, note: note.trim() } : { level }
    const ok = await run(() => api.addItem('mood', data, isPrivate ? 'private' : 'shared'))
    if (ok) {
      setEditing(false)
      setLevel(null)
      setNote('')
      setIsPrivate(false)
      onSaved()
    }
  }

  return (
    <article className="card mood">
      <p className="eyebrow">{me.displayName} (me)</p>
      {!showPicker && latest ? (
        <>
          <MoodView mood={latest} />
          <button className="button small" onClick={() => setEditing(true)}>
            Update
          </button>
        </>
      ) : (
        <form onSubmit={save} className="mood-form">
          <p className="mood-question">How are you feeling?</p>
          <div className="faces" role="radiogroup" aria-label="Mood">
            {MOODS.map((m) => (
              <button
                type="button"
                key={m.level}
                role="radio"
                aria-checked={level === m.level}
                aria-label={m.label}
                title={m.label}
                onClick={() => setLevel(m.level)}
              >
                {m.face}
              </button>
            ))}
          </div>
          {level && (
            <>
              <Field label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} placeholder="Long day at work" />
              <label className="check">
                <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
                Only me
              </label>
              {error && <p className="error">{error}</p>}
              <div className="row">
                <button className="button primary small" disabled={busy}>
                  {busy ? 'Saving…' : `Save ${moodFor(level).label.toLowerCase()}`}
                </button>
                {editing && (
                  <button type="button" className="button small" onClick={() => setEditing(false)}>
                    Cancel
                  </button>
                )}
              </div>
            </>
          )}
        </form>
      )}
    </article>
  )
}

function PartnerMood({ partner, latest }: { partner: Member; latest: Item<MoodData> | null }) {
  const [sent, setSent] = useState<string | null>(null)
  const { busy, error, run } = useSubmit()

  async function send(text: string) {
    const ok = await run(() => api.addItem<NudgeData>('nudge', { text, to: partner.id }))
    if (ok) {
      setSent(text)
      setTimeout(() => setSent(null), 2500)
    }
  }

  return (
    <article className="card mood">
      <p className="eyebrow">{partner.displayName}</p>
      {latest ? <MoodView mood={latest} /> : <p className="muted">No check-in yet</p>}
      <div className="chips" aria-label={`Send ${partner.displayName} a quick reply`}>
        {QUICK_REPLIES.map((text) => (
          <button key={text} className="chip" disabled={busy} onClick={() => send(text)}>
            {sent === text ? 'Sent ✓' : text}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
    </article>
  )
}

function MoodView({ mood }: { mood: Item<MoodData> }) {
  const m = moodFor(mood.data.level)
  return (
    <div className="mood-view">
      <span className="face" aria-hidden>
        {m.face}
      </span>
      <div>
        <p className="mood-label">
          {m.label}
          {mood.visibility === 'private' && <span className="tag">Only me</span>}
        </p>
        {mood.data.note && <p className="mood-note">{mood.data.note}</p>}
        <p className="muted small">{timeAgo(mood.createdAt)}</p>
      </div>
    </div>
  )
}

function UpcomingCard({ space, today }: { space: Space; today: string }) {
  const countdowns = useItems<CountdownData>('countdown')
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const { busy, error, run } = useSubmit()
  const list = upcomingDates(space, countdowns.data ?? [], today).slice(0, 6)

  async function add(e: FormEvent) {
    e.preventDefault()
    const ok = await run(() => api.addItem<CountdownData>('countdown', { title: title.trim(), date }))
    if (ok) {
      setTitle('')
      setDate('')
      setAdding(false)
      countdowns.reload()
    }
  }

  async function remove(id: string) {
    if (await run(() => api.removeItem(id))) countdowns.reload()
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Coming up</h2>
        <button className="button small" onClick={() => setAdding((a) => !a)}>
          {adding ? 'Close' : 'Add a date'}
        </button>
      </div>

      {adding && (
        <form className="form inline-form" onSubmit={add}>
          <Field label="What" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={60} placeholder="Trip to Penang" />
          <Field label="When" type="date" value={date} onChange={(e) => setDate(e.target.value)} required min={today} />
          <button className="button primary small" disabled={busy}>
            Add
          </button>
        </form>
      )}

      {list.length === 0 ? (
        <p className="muted">Add birthdays in More, or a date you're looking forward to.</p>
      ) : (
        <ul className="upcoming">
          {list.map((u) => (
            <li key={u.key}>
              <div>
                <p>{u.title}</p>
                <p className="muted small">{formatDate(u.date, today)}</p>
              </div>
              <span className={u.daysLeft <= 7 ? 'days soon' : 'days'}>{daysLeftLabel(u.daysLeft)}</span>
              {u.itemId && (
                <button className="icon-button" onClick={() => remove(u.itemId!)} aria-label={`Remove ${u.title}`}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  )
}
