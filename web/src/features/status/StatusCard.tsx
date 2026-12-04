import { relativeDay, todayISO } from '../../lib/dates'
import { useEffect, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useItems, useLang } from '../../lib/hooks'
import { appLocale, getLang, t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import type { Item, Space } from '../../lib/types'
import { effectiveStatus, STATUS_DURATIONS, STATUS_PRESETS, statusText, untilFrom, type StatusData, type StatusScheduleData } from './statusLogic'
import type { EventData } from '../../lib/freeTime'
import { DAY_SHORT } from '../bucket/bucketDays'

const clock = (iso: string) => new Date(iso).toLocaleTimeString(appLocale(), { hour: 'numeric', minute: '2-digit' })

/** Re-renders every half minute so statuses end on time. */
export function useNowTick() {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])
  return now
}

/**
 * Everyone's status right now: set by hand, from a timetable event, or from a repeating status.
 * One place for Us, Timetable and chat to ask.
 */
export function useStatuses() {
  const statuses = useItems<StatusData>('status', 20)
  const schedules = useItems<StatusScheduleData>('status_schedule')
  const events = useItems<EventData & { status?: Pick<StatusData, 'emoji' | 'text' | 'textZh'> | null }>('event')
  return {
    statusOf: (member: string, now: number) => effectiveStatus(statuses.data, schedules.data, events.data, member, now),
    schedules,
    reload: () => {
      statuses.reload()
      schedules.reload()
    },
  }
}

/** "3:00 PM" today; "Wed 3 Dec, 3:00 PM" on another day. */
function untilLabel(iso: string): string {
  const d = new Date(iso)
  const sameDay = d.toDateString() === new Date().toDateString()
  return sameDay ? clock(iso) : `${relativeDay(todayISO(d)) ?? d.toLocaleDateString(appLocale(), { weekday: 'short', day: 'numeric', month: 'short' })}, ${clock(iso)}`
}

/** "💼 In a meeting · until 3:00 PM" (or without the time). */
export function StatusLine({ status }: { status: Item<StatusData> }) {
  const lang = useLang()
  const s = status.data
  return (
    <>
      <span aria-hidden>{s.emoji}</span> {statusText(s, lang)}
      {s.until && <span className="status-until"> · {t('until {time}', { time: untilLabel(s.until) })}</span>}
      {s.auto && (
        <span className="status-auto" title={s.auto === 'event' ? t('From your timetable') : t('Repeating status')}>
          {' '}
          {s.auto === 'event' ? '📅' : '🔁'}
        </span>
      )}
    </>
  )
}

/** On Us: what each of us is up to, so the other knows when not to disturb. */
export function StatusCard({ space }: { space: Space }) {
  const statuses = useStatuses()
  const now = useNowTick()
  const [editing, setEditing] = useState(false)
  const { busy, error, run } = useSubmit()
  const partner = space.members.find((m) => m.id !== space.me)
  const mine = statuses.statusOf(space.me, now)
  const theirs = partner ? statuses.statusOf(partner.id, now) : null
  const first = partner?.displayName ?? ''

  async function free(el: Element) {
    if (await run(() => api.addItem<StatusData>('status', { emoji: '🙌', text: '', textZh: '', until: null }))) {
      celebrate(['🙌', '✨'], el, 8)
      statuses.reload()
    }
  }

  return (
    <section className={theirs ? 'card status-card partner-busy' : 'card status-card'}>
      {partner && (
        <div className="status-row">
          <span className="status-who">{first}</span>
          {theirs ? (
            <span className="status-pill busy">
              <StatusLine status={theirs} />
            </span>
          ) : (
            <span className="status-pill free">🟢 {t('Free')}</span>
          )}
        </div>
      )}
      {theirs && <p className="status-hint small">🤫 {t('{name} is busy. Messages still arrive; they’ll reply when they can.', { name: first })}</p>}
      <div className="status-row">
        <span className="status-who">{t('Me')}</span>
        {mine ? (
          <>
            <button className="status-pill busy mine" onClick={() => setEditing(true)}>
              <StatusLine status={mine} />
            </button>
            <button className="button small" onClick={(e) => free(e.currentTarget)} disabled={busy}>
              🙌 {t('I’m free')}
            </button>
          </>
        ) : (
          <button className="status-pill set" onClick={() => setEditing(true)}>
            ✏️ {t('Set my status')}
          </button>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      {editing && (
        <StatusSheet current={mine?.data ?? null} me={space.me} schedules={statuses.schedules.data ?? []} onClose={() => setEditing(false)} onSaved={statuses.reload} />
      )}
    </section>
  )
}

/** Opens on what I chose last time (my current status), so changing one thing keeps the rest. */
function StatusSheet(props: { current: StatusData | null; me: string; schedules: Item<StatusScheduleData>[]; onClose: () => void; onSaved: () => void }) {
  const { current, onClose, onSaved } = props
  const presetIndex = current ? STATUS_PRESETS.findIndex((p) => p.text === current.text) : 0
  const [preset, setPreset] = useState<number | null>(presetIndex >= 0 ? presetIndex : null)
  const [custom, setCustom] = useState(current && presetIndex < 0 ? current.text : '')
  const [emoji, setEmoji] = useState(current && presetIndex < 0 ? current.emoji : '🙊')
  // Its end: the exact time I picked (shown as "Until…"), or "until I change it".
  const [minutes, setMinutes] = useState(current ? (current.until ? -1 : 0) : 60)
  /** A chosen end ("until Friday 6 pm"), as a local date-time; used when minutes is -1. */
  const [pickUntil, setPickUntil] = useState(() => localInput(current?.until ? new Date(current.until) : new Date(Date.now() + 3 * 3_600_000)))
  const { busy, error, run, setError } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    const p = preset !== null ? STATUS_PRESETS[preset] : null
    const words = custom.trim()
    if (!p && !words) return
    let until = untilFrom(Math.max(0, minutes))
    if (minutes === -1) {
      const at = new Date(pickUntil)
      if (!(at.getTime() > Date.now())) return setError(t('Pick a time that hasn’t passed yet.'))
      until = at.toISOString()
    }
    const data: StatusData = p ? { emoji: p.emoji, text: p.text, textZh: p.zh, until } : { emoji: emoji.trim() || '🙊', text: words, textZh: words, until }
    if (await run(() => api.addItem('status', data))) {
      onSaved()
      onClose()
    }
  }

  const label = (m: number) => (m === 0 ? t('Until I change it') : m < 60 ? t('{n} min', { n: m }) : t('{n} h', { n: m / 60 }))

  return (
    <Sheet title={t('What are you up to?')} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <div className="status-grid" role="radiogroup" aria-label={t('Status')}>
          {STATUS_PRESETS.map((p, i) => (
            <button
              key={p.text}
              type="button"
              role="radio"
              aria-checked={preset === i}
              className={preset === i ? 'status-option selected' : 'status-option'}
              onClick={() => {
                setPreset(i)
                setCustom('')
              }}
            >
              <span aria-hidden>{p.emoji}</span>
              {t(p.text)}
            </button>
          ))}
        </div>
        <div className="status-custom">
          <Field label={t('Emoji')} value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={4} className="status-emoji-input" />
          <Field
            label={t('Or write your own')}
            value={custom}
            onChange={(e) => {
              setCustom(e.target.value)
              setPreset(e.target.value.trim() ? null : 0)
            }}
            maxLength={40}
            placeholder={t('Exam until 4pm, please don’t call')}
          />
        </div>
        <div className="field">
          <span className="field-label">{t('For how long?')}</span>
          <div className="chips" role="radiogroup" aria-label={t('For how long?')}>
            {STATUS_DURATIONS.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={minutes === m} className={minutes === m ? 'chip selected' : 'chip'} onClick={() => setMinutes(m)}>
                {label(m)}
              </button>
            ))}
            <button type="button" role="radio" aria-checked={minutes === -1} className={minutes === -1 ? 'chip selected' : 'chip'} onClick={() => setMinutes(-1)}>
              🗓️ {t('Until…')}
            </button>
          </div>
          {minutes === -1 && (
            <Field label={t('Until')} type="datetime-local" value={pickUntil} min={localInput(new Date())} onChange={(e) => setPickUntil(e.target.value)} />
          )}
        </div>
        <p className="muted small">{t('Your partner sees it on Us and in chat, and gets a quiet heads-up.')}</p>
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy || (preset === null && !custom.trim())}>
          {t('Set status')}
        </button>
      </form>
      <RepeatingStatuses me={props.me} list={props.schedules.filter((x) => x.owner === props.me)} onChanged={onSaved} />
    </Sheet>
  )
}

/** A Date as the value of a datetime-local input (this phone's time). */
function localInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const DAY_PRESETS: { label: string; days: number[] }[] = [
  { label: 'Weekdays', days: [1, 2, 3, 4, 5] },
  { label: 'Weekends', days: [0, 6] },
  { label: 'Every day', days: [0, 1, 2, 3, 4, 5, 6] },
]
const sameDays = (a: number[], b: number[]) => [...a].sort().join() === [...b].sort().join()

/** "Weekdays 09:00–18:00", "Mon, Wed 19:00–21:00". */
function scheduleLabel(s: StatusScheduleData): string {
  const preset = DAY_PRESETS.find((p) => sameDays(p.days, s.days))
  const days = preset ? t(preset.label) : [...s.days].sort().map((d) => t(DAY_SHORT[d])).join(', ')
  return `${days} ${s.from}–${s.to}`
}

/** My statuses that come back on their own ("💻 Working, weekdays 9–6"). */
function RepeatingStatuses({ me, list, onChanged }: { me: string; list: Item<StatusScheduleData>[]; onChanged: () => void }) {
  const [editing, setEditing] = useState<Item<StatusScheduleData> | 'new' | null>(null)
  const { busy, error, run } = useSubmit()
  void me
  async function toggle(x: Item<StatusScheduleData>) {
    if (await run(() => api.updateItem(x.id, { ...x.data, active: x.data.active === false }))) onChanged()
  }
  return (
    <section className="repeating-statuses">
      <div className="card-head">
        <h3>🔁 {t('Repeating statuses')}</h3>
        {!editing && (
          <button type="button" className="button small" onClick={() => setEditing('new')}>
            + {t('Add')}
          </button>
        )}
      </div>
      {!editing && list.length === 0 && <p className="muted small">{t('Like “💻 Working, weekdays 9:00–18:00”. It turns on and off by itself.')}</p>}
      {!editing && list.length > 0 && (
        <ul className="list">
          {list.map((x) => (
            <li key={x.id} className={x.data.active === false ? 'repeat-status off' : 'repeat-status'}>
              <button type="button" className="row-button" onClick={() => setEditing(x)}>
                <span>
                  {x.data.emoji} {statusText({ ...x.data, until: null }, getLangSafe())}
                </span>
                <span className="muted small">{scheduleLabel(x.data)}</span>
              </button>
              <label className="check small">
                <input type="checkbox" checked={x.data.active !== false} onChange={() => toggle(x)} disabled={busy} aria-label={t('On')} />
              </label>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <ScheduleForm
          item={editing === 'new' ? null : editing}
          onDone={() => {
            setEditing(null)
            onChanged()
          }}
          onCancel={() => setEditing(null)}
        />
      )}
      {error && <p className="error">{error}</p>}
    </section>
  )
}

function ScheduleForm({ item, onDone, onCancel }: { item: Item<StatusScheduleData> | null; onDone: () => void; onCancel: () => void }) {
  const d = item?.data
  const startPreset = d ? STATUS_PRESETS.findIndex((p) => p.text === d.text) : 2
  const [preset, setPreset] = useState<number | null>(startPreset >= 0 ? startPreset : null)
  const [custom, setCustom] = useState(d && startPreset < 0 ? d.text : '')
  const [emoji, setEmoji] = useState(d && startPreset < 0 ? d.emoji : '🙊')
  const [days, setDays] = useState<number[]>(d?.days ?? [1, 2, 3, 4, 5])
  const [from, setFrom] = useState(d?.from ?? '09:00')
  const [to, setTo] = useState(d?.to ?? '18:00')
  const { busy, error, run, setError } = useSubmit()

  async function save() {
    const p = preset !== null ? STATUS_PRESETS[preset] : null
    const words = custom.trim()
    if (!p && !words) return setError(t('Pick a status or write your own.'))
    if (!days.length) return setError(t('Pick at least one day.'))
    if (from === to) return setError(t('The start and end can’t be the same.'))
    const data: StatusScheduleData = {
      ...(p ? { emoji: p.emoji, text: p.text, textZh: p.zh } : { emoji: emoji.trim() || '🙊', text: words, textZh: words }),
      days,
      from,
      to,
      active: d?.active ?? true,
    }
    if (await run(() => (item ? api.updateItem(item.id, data) : api.addItem('status_schedule', data)))) onDone()
  }
  async function remove() {
    if (item && window.confirm(t('Delete this repeating status?')) && (await run(() => api.removeItem(item.id)))) onDone()
  }

  return (
    <div className="form schedule-form">
      <div className="chips">
        {STATUS_PRESETS.map((p, i) => (
          <button
            type="button"
            key={p.text}
            className={preset === i ? 'chip selected' : 'chip'}
            onClick={() => {
              setPreset(i)
              setCustom('')
            }}
          >
            {p.emoji} {t(p.text)}
          </button>
        ))}
      </div>
      <div className="status-custom">
        <Field label={t('Emoji')} value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={4} className="status-emoji-input" />
        <Field
          label={t('Or write your own')}
          value={custom}
          onChange={(e) => {
            setCustom(e.target.value)
            setPreset(e.target.value.trim() ? null : 2)
          }}
          maxLength={40}
        />
      </div>
      <div className="field">
        <span className="field-label">{t('On these days')}</span>
        <div className="chips">
          {DAY_PRESETS.map((p) => (
            <button type="button" key={p.label} className={sameDays(p.days, days) ? 'chip selected' : 'chip'} onClick={() => setDays(p.days)}>
              {t(p.label)}
            </button>
          ))}
        </div>
        <div className="weekday-picker">
          {DAY_SHORT.map((label, n) => (
            <button
              type="button"
              key={label}
              className={days.includes(n) ? 'chip selected' : 'chip'}
              aria-pressed={days.includes(n)}
              onClick={() => setDays((list) => (list.includes(n) ? list.filter((x) => x !== n) : [...list, n].sort()))}
            >
              {t(label)}
            </button>
          ))}
        </div>
      </div>
      <div className="due-fields">
        <Field label={t('From')} type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Field label={t('To')} type="time" value={to} onChange={(e) => setTo(e.target.value)} hint={to < from ? t('Ends the next morning') : undefined} />
      </div>
      {error && <p className="error">{error}</p>}
      <div className="form-actions">
        <button type="button" className="button primary" onClick={save} disabled={busy}>
          {t('Save')}
        </button>
        <button type="button" className="button" onClick={onCancel}>
          {t('Cancel')}
        </button>
        {item && (
          <button type="button" className="button danger" onClick={remove} disabled={busy}>
            {t('Delete')}
          </button>
        )}
      </div>
    </div>
  )
}

function getLangSafe(): 'en' | 'zh' {
  return getLang()
}
