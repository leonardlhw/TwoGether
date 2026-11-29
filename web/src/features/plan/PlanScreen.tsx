import { useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { daysBetween, formatDate, todayISO } from '../../lib/dates'
import { freeTogether, type EventData } from '../../lib/freeTime'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import type { Item, Space } from '../../lib/types'

interface GoalData {
  title: string
  target: number
  current: number
  unit: string
}

interface TodoData {
  text: string
  done: boolean
  /** A member id, or 'both'. */
  assignee: string
}

type Section = 'goals' | 'todos' | 'timetable'

export function PlanScreen({ space }: { space: Space }) {
  const [section, setSection] = useState<Section>('goals')
  return (
    <>
      <Segmented
        label={t('Plan')}
        value={section}
        onChange={setSection}
        options={[
          { value: 'goals', label: t('Goals') },
          { value: 'todos', label: t('To-dos') },
          { value: 'timetable', label: t('Timetable') },
        ]}
      />
      {section === 'goals' && <Goals />}
      {section === 'todos' && <Todos space={space} />}
      {section === 'timetable' && <Timetable space={space} />}
    </>
  )
}

/** "Me", the partner's name, or "Both of us". */
function whoName(space: Space, id: string) {
  if (id === 'both') return t('Both of us')
  if (id === space.me) return t('Me')
  return space.members.find((m) => m.id === id)?.displayName ?? '?'
}

function whoOptions(space: Space) {
  const partner = space.members.find((m) => m.id !== space.me)
  return [
    { value: 'both', label: t('Both of us') },
    { value: space.me, label: t('Me') },
    ...(partner ? [{ value: partner.id, label: partner.displayName }] : []),
  ]
}

function Goals() {
  const goals = useItems<GoalData>('goal')
  const [title, setTitle] = useState('')
  const [target, setTarget] = useState('')
  const [unit, setUnit] = useState('')
  const { busy, error, run } = useSubmit()

  async function add(e: FormEvent) {
    e.preventDefault()
    const data: GoalData = { title: title.trim(), target: Math.max(1, Number(target) || 1), current: 0, unit: unit.trim() }
    if (await run(() => api.addItem('goal', data))) {
      setTitle('')
      setTarget('')
      setUnit('')
      goals.reload()
    }
  }

  async function step(goal: Item<GoalData>, by: number) {
    const current = Math.max(0, Math.min(goal.data.target, goal.data.current + by))
    if (await run(() => api.updateItem(goal.id, { ...goal.data, current }))) goals.reload()
  }

  async function remove(goal: Item<GoalData>) {
    if (window.confirm(t('Delete the goal "{name}"?', { name: goal.data.title }))) {
      if (await run(() => api.removeItem(goal.id))) goals.reload()
    }
  }

  return (
    <>
      {(goals.data ?? []).map((g) => {
        const done = g.data.current >= g.data.target
        return (
          <article key={g.id} className={done ? 'card goal done' : 'card goal'}>
            <div className="card-head">
              <h2>{g.data.title}</h2>
              <button className="icon-button" onClick={() => remove(g)} aria-label={t('Delete')}>
                ×
              </button>
            </div>
            <div className="bar big" aria-hidden>
              <span style={{ width: `${(g.data.current / g.data.target) * 100}%` }} />
            </div>
            <div className="goal-row">
              <p>
                <strong>{g.data.current}</strong> / {g.data.target} {g.data.unit}
                {done && <span className="tag good">{t('Done! 🎉')}</span>}
              </p>
              <div className="row">
                <button className="button small" onClick={() => step(g, -1)} aria-label={t('One less')} disabled={g.data.current === 0}>
                  −
                </button>
                <button className="button primary small" onClick={() => step(g, 1)} aria-label={t('One more')} disabled={done}>
                  +1
                </button>
              </div>
            </div>
          </article>
        )
      })}
      <form className="card form" onSubmit={add}>
        <h2>{t('New goal')}</h2>
        <Field label={t('Goal')} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={60} placeholder={t('Cook at home together')} />
        <div className="two-col">
          <Field label={t('Target')} value={target} onChange={(e) => setTarget(e.target.value)} inputMode="numeric" required placeholder="10" />
          <Field label={t('Unit (optional)')} value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={20} placeholder={t('times')} />
        </div>
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {t('Add goal')}
        </button>
      </form>
    </>
  )
}

function Todos({ space }: { space: Space }) {
  const todos = useItems<TodoData>('todo')
  const [text, setText] = useState('')
  const [assignee, setAssignee] = useState('both')
  const { busy, error, run } = useSubmit()
  const list = [...(todos.data ?? [])].sort((a, b) => Number(a.data.done) - Number(b.data.done))

  async function add(e: FormEvent) {
    e.preventDefault()
    if (await run(() => api.addItem<TodoData>('todo', { text: text.trim(), done: false, assignee }))) {
      setText('')
      todos.reload()
    }
  }

  async function toggle(todo: Item<TodoData>) {
    if (await run(() => api.updateItem(todo.id, { ...todo.data, done: !todo.data.done }))) todos.reload()
  }

  async function remove(todo: Item<TodoData>) {
    if (await run(() => api.removeItem(todo.id))) todos.reload()
  }

  return (
    <section className="card">
      <form className="form inline-form" onSubmit={add}>
        <Field label={t('New to-do')} value={text} onChange={(e) => setText(e.target.value)} required maxLength={80} placeholder={t('Book the cinema tickets')} />
        <Segmented label={t('Who')} value={assignee} onChange={setAssignee} options={whoOptions(space)} />
        <button className="button primary small" disabled={busy}>
          {t('Add')}
        </button>
      </form>
      {list.length === 0 ? (
        <p className="muted small">{t('Nothing to do. Enjoy it!')}</p>
      ) : (
        <ul className="list todos">
          {list.map((todo) => (
            <li key={todo.id} className={todo.data.done ? 'done' : ''}>
              <label className="check grow">
                <input type="checkbox" checked={todo.data.done} onChange={() => toggle(todo)} />
                <span>
                  {todo.data.text}
                  <span className="muted small"> · {whoName(space, todo.data.assignee)}</span>
                </span>
              </label>
              <button className="icon-button" onClick={() => remove(todo)} aria-label={t('Delete')}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  )
}

function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + days))
  return next.toISOString().slice(0, 10)
}

function Timetable({ space }: { space: Space }) {
  const today = todayISO()
  const events = useItems<EventData>('event')
  const [date, setDate] = useState(today)
  const [title, setTitle] = useState('')
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('10:00')
  const [who, setWho] = useState(space.me)
  const { busy, error, run, setError } = useSubmit()

  const all = (events.data ?? []).map((e) => e.data)
  const day = (events.data ?? []).filter((e) => e.data.date === date).sort((a, b) => a.data.start.localeCompare(b.data.start))
  const free = freeTogether(all, date)
  const offset = daysBetween(today, date)

  async function add(e: FormEvent) {
    e.preventDefault()
    if (end <= start) {
      setError(t('The end time must be after the start time.'))
      return
    }
    if (await run(() => api.addItem<EventData>('event', { title: title.trim(), date, start, end, who }))) {
      setTitle('')
      events.reload()
    }
  }

  async function remove(item: Item<EventData>) {
    if (await run(() => api.removeItem(item.id))) events.reload()
  }

  return (
    <>
      <section className="card">
        <div className="day-nav">
          <button className="button small" onClick={() => setDate(shiftDate(date, -1))} aria-label={t('Previous day')}>
            ‹
          </button>
          <p>
            <strong>{offset === 0 ? t('Today') : offset === 1 ? t('Tomorrow') : offset === -1 ? t('Yesterday') : formatDate(date)}</strong>
            {Math.abs(offset) <= 1 && <span className="muted small"> · {formatDate(date)}</span>}
          </p>
          <button className="button small" onClick={() => setDate(shiftDate(date, 1))} aria-label={t('Next day')}>
            ›
          </button>
        </div>

        <h2 className="free-title">{t('Free together')}</h2>
        {free.length === 0 ? (
          <p className="muted small">{t('No free time together between 08:00 and 23:00.')}</p>
        ) : (
          <div className="chips">
            {free.map((f) => (
              <span key={f.start} className="chip free">
                {f.start}–{f.end}
              </span>
            ))}
          </div>
        )}

        <ul className="list schedule">
          {day.length === 0 && <li className="muted small">{t('Nothing planned this day.')}</li>}
          {day.map((item) => (
            <li key={item.id}>
              <span className="num time">
                {item.data.start}–{item.data.end}
              </span>
              <div>
                <p>{item.data.title}</p>
                <p className="muted small">{whoName(space, item.data.who)}</p>
              </div>
              <button className="icon-button" onClick={() => remove(item)} aria-label={t('Delete')}>
                ×
              </button>
            </li>
          ))}
        </ul>
      </section>

      <form className="card form" onSubmit={add}>
        <h2>{t('Add to {day}', { day: formatDate(date) })}</h2>
        <Field label={t('What')} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={50} placeholder={t('Class, work shift, gym…')} />
        <div className="two-col">
          <Field label={t('From')} type="time" value={start} onChange={(e) => setStart(e.target.value)} required />
          <Field label={t('To')} type="time" value={end} onChange={(e) => setEnd(e.target.value)} required />
        </div>
        <Segmented label={t('Who')} value={who} onChange={setWho} options={whoOptions(space)} />
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {t('Add')}
        </button>
      </form>
    </>
  )
}
