import { useEffect, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useItems, useLang } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import type { Item, Space } from '../../lib/types'
import { currentStatus, STATUS_DURATIONS, STATUS_PRESETS, statusText, untilFrom, type StatusData } from './statusLogic'

const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** Re-renders every half minute so statuses end on time. */
export function useNowTick() {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])
  return now
}

/** "3:00 PM" today; "Wed 3 Dec, 3:00 PM" on another day. */
function untilLabel(iso: string): string {
  const d = new Date(iso)
  const sameDay = d.toDateString() === new Date().toDateString()
  return sameDay ? clock(iso) : `${d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}, ${clock(iso)}`
}

/** "💼 In a meeting · until 3:00 PM" (or without the time). */
export function StatusLine({ status }: { status: Item<StatusData> }) {
  const lang = useLang()
  const s = status.data
  return (
    <>
      <span aria-hidden>{s.emoji}</span> {statusText(s, lang)}
      {s.until && <span className="status-until"> · {t('until {time}', { time: untilLabel(s.until) })}</span>}
    </>
  )
}

/** On Us: what each of us is up to, so the other knows when not to disturb. */
export function StatusCard({ space }: { space: Space }) {
  const statuses = useItems<StatusData>('status', 20)
  const now = useNowTick()
  const [editing, setEditing] = useState(false)
  const { busy, error, run } = useSubmit()
  const partner = space.members.find((m) => m.id !== space.me)
  const mine = currentStatus(statuses.data, space.me, now)
  const theirs = partner ? currentStatus(statuses.data, partner.id, now) : null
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
      {editing && <StatusSheet current={mine?.data ?? null} onClose={() => setEditing(false)} onSaved={statuses.reload} />}
    </section>
  )
}

/** Opens on what I chose last time (my current status), so changing one thing keeps the rest. */
function StatusSheet({ current, onClose, onSaved }: { current: StatusData | null; onClose: () => void; onSaved: () => void }) {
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
    </Sheet>
  )
}

/** A Date as the value of a datetime-local input (this phone's time). */
function localInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
