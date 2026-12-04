import { useEffect, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { appLocale, t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import type { Item, Space } from '../../lib/types'
import { goalOf, type BodyGoalData } from '../body/bodyLogic'
import { Segmented } from '../../components/Segmented'
import { asleepNow, bedClock, formatHours, hoursOf, lastNights, summary, type SleepData } from './sleepLogic'

const clock = (iso: string) => new Date(iso).toLocaleTimeString(appLocale(), { hour: 'numeric', minute: '2-digit' })

/** "Good night" and "Good morning" for both of us, and how we've slept this week. */
export function SleepScreen({ space }: { space: Space }) {
  const sleeps = useItems<SleepData>('sleep')
  const goals = useItems<BodyGoalData>('body_goal')
  const [goalOpen, setGoalOpen] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [who, setWho] = useState(space.me)
  const [fixing, setFixing] = useState<Item<SleepData> | 'new' | null>(null)
  const { busy, error, run } = useSubmit()
  const all = [...(sleeps.data ?? [])].reverse() // newest first
  const today = todayISO()
  const partner = space.members.find((m) => m.id !== space.me)
  const mine = asleepNow(all, space.me, now)
  const theirs = partner ? asleepNow(all, partner.id, now) : null
  const lastMine = all.find((s) => s.owner === space.me && s.data.end) ?? null
  const lastTheirs = partner ? (all.find((s) => s.owner === partner.id && s.data.end) ?? null) : null

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])

  async function goodNight(el: Element) {
    if (await run(() => api.addItem<SleepData>('sleep', { start: new Date().toISOString(), end: null }))) {
      celebrate(['🌙', '💤', '⭐'], el, 16)
      sleeps.reload()
    }
  }

  async function goodMorning(el: Element) {
    if (!mine) return
    if (await run(() => api.updateItem<SleepData>(mine.id, { ...mine.data, end: new Date().toISOString() }))) {
      celebrate(['☀️', '🌤️', '✨'], el, 16)
      sleeps.reload()
    }
  }

  const nights = lastNights(all, who, today, 7)
  const sum = summary(nights)
  const TARGET = goalOf(goals.data, who).sleepHours ?? 8
  const hitNights = nights.filter((n) => n.hours >= TARGET - 0.25).length
  const max = Math.max(TARGET + 1, ...nights.map((n) => n.hours))
  const dayName = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(appLocale(), { weekday: 'narrow' })

  return (
    <div className="stack">
      <section className={mine ? 'card sleep-hero night' : 'card sleep-hero'}>
        {mine ? (
          <>
            <span className="sleep-moon" aria-hidden>
              🌙
            </span>
            <p className="sleep-big">{formatHours((now - new Date(mine.data.start).getTime()) / 3_600_000)}</p>
            <p className="muted">{t('Asleep since {time}', { time: clock(mine.data.start) })}</p>
            <button className="button primary big" onClick={(e) => goodMorning(e.currentTarget)} disabled={busy}>
              ☀️ {t('Good morning')}
            </button>
          </>
        ) : (
          <>
            <span className="sleep-moon" aria-hidden>
              ☀️
            </span>
            {lastMine && todayISO(new Date(lastMine.data.end!)) === today ? (
              <p className="sleep-big">{t('Slept {time}', { time: formatHours(hoursOf(lastMine.data)) })}</p>
            ) : (
              <p className="sleep-big small-big">{t('Going to bed?')}</p>
            )}
            <button className="button primary big" onClick={(e) => goodNight(e.currentTarget)} disabled={busy}>
              🌙 {t('Good night')}
            </button>
          </>
        )}
        {partner && (
          <p className="sleep-partner">
            {theirs
              ? `💤 ${t('{name} is asleep since {time}', { name: partner.displayName, time: clock(theirs.data.start) })}`
              : lastTheirs && todayISO(new Date(lastTheirs.data.end!)) === today
                ? `☀️ ${t('{name} woke up at {time} ({hours})', { name: partner.displayName, time: clock(lastTheirs.data.end!), hours: formatHours(hoursOf(lastTheirs.data)) })}`
                : `🙂 ${t('{name} is awake', { name: partner.displayName })}`}
          </p>
        )}
        {error && <p className="error">{error}</p>}
        <button className="link-button" onClick={() => setFixing(lastMine ?? 'new')}>
          {t('Forgot to tap? Fix last night')}
        </button>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>{t('Last 7 nights')}</h2>
          {partner && (
            <div className="chips">
              {space.members.map((m) => (
                <button key={m.id} className={who === m.id ? 'chip selected' : 'chip'} onClick={() => setWho(m.id)}>
                  {m.id === space.me ? t('Me') : m.displayName}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="sleep-chart" role="img" aria-label={t('Hours slept each night')}>
          <div className="sleep-target" style={{ bottom: `calc(20px + ${TARGET / max} * (100% - 40px))` }}>
            <span>{TARGET}h</span>
          </div>
          {nights.map((n) => (
            <div key={n.day} className="sleep-day" title={formatHours(n.hours)}>
              <span className="sleep-hours">{n.hours ? n.hours.toFixed(1) : ''}</span>
              <div className="sleep-track">
                <div className={n.hours >= TARGET - 0.25 ? 'sleep-bar good' : n.hours > 0 ? 'sleep-bar short' : 'sleep-bar'} style={{ height: `${(n.hours / max) * 100}%` }} />
              </div>
              <span className="muted small">{dayName(n.day)}</span>
            </div>
          ))}
        </div>
        <div className="sleep-stats">
          <div>
            <strong>{sum.tracked ? formatHours(sum.avg) : '–'}</strong>
            <span>{t('Average')}</span>
          </div>
          <div>
            <strong>{sum.avgBed !== null ? bedClock(sum.avgBed) : '–'}</strong>
            <span>{t('Usual bedtime')}</span>
          </div>
          <div>
            <strong className={sum.late ? 'late' : undefined}>{sum.late}</strong>
            <span>{t('After 1 am')}</span>
          </div>
        </div>
        <div className="sleep-goal-row">
          <p className="small">
            🎯 {t('Goal {h}h a night · hit {n}/7', { h: TARGET, n: hitNights })}
            {who === space.me && goalOf(goals.data, space.me).bedtime && <span className="muted"> · 🔔 {goalOf(goals.data, space.me).bedtime}</span>}
          </p>
          {who === space.me && (
            <button className="button small" onClick={() => setGoalOpen(true)}>
              {t('Change')}
            </button>
          )}
        </div>
      </section>
      {goalOpen && <SleepGoalSheet item={goals.data?.find((g) => g.owner === space.me) ?? null} onClose={() => setGoalOpen(false)} onSaved={goals.reload} />}

      {fixing && <FixSheet item={fixing === 'new' ? null : fixing} onClose={() => setFixing(null)} onSaved={sleeps.reload} />}
    </div>
  )
}

/** Set the bedtime and wake-up time by hand (for a night you forgot to tap). */
function FixSheet({ item, onClose, onSaved }: { item: Item<SleepData> | null; onClose: () => void; onSaved: () => void }) {
  const local = (iso: string) => {
    const d = new Date(iso)
    return `${todayISO(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }
  const yesterday11 = new Date()
  yesterday11.setDate(yesterday11.getDate() - 1)
  yesterday11.setHours(23, 0, 0, 0)
  const today7 = new Date()
  today7.setHours(7, 0, 0, 0)
  const [start, setStart] = useState(local(item?.data.start ?? yesterday11.toISOString()))
  const [end, setEnd] = useState(local(item?.data.end ?? today7.toISOString()))
  const { busy, error, run, setError } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    const s = new Date(start)
    const en = new Date(end)
    if (!(en > s) || en.getTime() - s.getTime() > 16 * 3_600_000) return setError(t('Wake-up must be after bedtime, within 16 hours.'))
    const data: SleepData = { start: s.toISOString(), end: en.toISOString() }
    if (await run(() => (item ? api.updateItem(item.id, data) : api.addItem('sleep', data)))) {
      onSaved()
      onClose()
    }
  }

  return (
    <Sheet title={t('Fix last night')} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label={t('Went to bed')} type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
        <Field label={t('Woke up')} type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {t('Save')}
        </button>
      </form>
    </Sheet>
  )
}

const BEDTIMES = ['', '22:00', '22:30', '23:00', '23:30', '00:00', '00:30']

/** My sleep goal (hours a night) and a reminder at bedtime if I haven't said good night. */
function SleepGoalSheet({ item, onClose, onSaved }: { item: Item<BodyGoalData> | null; onClose: () => void; onSaved: () => void }) {
  const current = goalOf(item ? [item] : [], item?.owner ?? '')
  const [hours, setHours] = useState(String(current.sleepHours ?? 8))
  const [bedtime, setBedtime] = useState(current.bedtime ?? '')
  const { busy, error, run } = useSubmit()

  async function save() {
    const data: BodyGoalData = { ...current, ...item?.data, sleepHours: Number(hours), bedtime: bedtime || null }
    if (await run(() => (item ? api.updateItem(item.id, data) : api.addItem('body_goal', data)))) {
      onSaved()
      onClose()
    }
  }

  return (
    <Sheet title={`😴 ${t('Sleep goal')}`} onClose={onClose}>
      <div className="form">
        <span className="field-label">{t('Hours a night')}</span>
        <Segmented label={t('Hours a night')} value={hours} onChange={setHours} options={['6', '7', '8', '9'].map((h) => ({ value: h, label: `${h}h` }))} />
        <span className="field-label">🔔 {t('Remind me to go to bed')}</span>
        <div className="chips">
          {BEDTIMES.map((b) => (
            <button key={b || 'off'} type="button" className={bedtime === b ? 'chip selected' : 'chip'} aria-pressed={bedtime === b} onClick={() => setBedtime(b)}>
              {b || t('Off')}
            </button>
          ))}
        </div>
        <p className="field-hint">{t('Only if you haven’t tapped Good night yet.')}</p>
        {error && <p className="error">{error}</p>}
        <button className="button primary" onClick={save} disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
      </div>
    </Sheet>
  )
}
