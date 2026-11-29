import { useCallback, useState, type FormEvent } from 'react'
import { celebrate } from '../../lib/motion'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import type { Item, Space } from '../../lib/types'
import { Sheet } from '../../components/Sheet'
import { todayISO } from '../../lib/dates'
import { takeIntent } from '../../lib/intent'
import { dueLabel, sortTodos, type TodoData } from './todoLogic'
import { Goals } from './Goals'
import { Timetable } from './Timetable'


type Section = 'goals' | 'todos' | 'timetable'

export function PlanScreen({ space }: { space: Space }) {
  const [section, setSection] = useState<Section>('todos')
  // Opened from Quick add: jump into the new to-do box.
  const [quickTodo] = useState(() => takeIntent('add-todo'))
  return (
    <>
      <Segmented
        label={t('Plan')}
        value={section}
        onChange={setSection}
        options={[
          { value: 'todos', label: t('To-dos') },
          { value: 'timetable', label: t('Timetable') },
          { value: 'goals', label: t('Goals') },
        ]}
      />
      {section === 'goals' && <Goals space={space} />}
      {section === 'todos' && <Todos space={space} focus={quickTodo} />}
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


const REMINDED_KEY = 'twogether.todoReminded'
const REMIND_GAP = 10 * 60_000

function readReminded(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(REMINDED_KEY) ?? '{}')
  } catch {
    return {}
  }
}

function Todos({ space, focus }: { space: Space; focus?: boolean }) {
  const todos = useItems<TodoData>('todo')
  const [text, setText] = useState('')
  const [assignee, setAssignee] = useState('both')
  const [withDate, setWithDate] = useState(false)
  const [dueDate, setDueDate] = useState(todayISO())
  const [dueTime, setDueTime] = useState('')
  const [editing, setEditing] = useState<Item<TodoData> | null>(null)
  const closeEdit = useCallback(() => setEditing(null), [])
  const { busy, error, run } = useSubmit()
  const today = todayISO()
  const list = sortTodos(todos.data ?? [])

  async function add(e: FormEvent) {
    e.preventDefault()
    const data: TodoData = { text: text.trim(), done: false, assignee, dueDate: withDate ? dueDate : null, dueTime: withDate && dueTime ? dueTime : null }
    if (await run(() => api.addItem<TodoData>('todo', data))) {
      setText('')
      setWithDate(false)
      setDueTime('')
      todos.reload()
    }
  }

  const partner = space.members.find((m) => m.id !== space.me)
  const [reminded, setReminded] = useState<Record<string, number>>(readReminded)

  /** A to-do that includes my partner: send them a nudge in chat (which also pings their phone). */
  async function remind(todo: Item<TodoData>, el: Element) {
    if (!partner) return
    const due = dueLabel(todo.data, today)
    const first = partner.displayName.trim().split(/\s+/)[0]
    const text = due
      ? t('⏰ {name}, a reminder: “{todo}” ({due})', { name: first, todo: todo.data.text, due: due.text })
      : t('⏰ {name}, a reminder: “{todo}”', { name: first, todo: todo.data.text })
    if (await run(() => api.addItem('chat', { text }))) {
      const next = { ...reminded, [todo.id]: Date.now() }
      setReminded(next)
      try {
        localStorage.setItem(REMINDED_KEY, JSON.stringify(next))
      } catch {
        // the button just won't wait
      }
      celebrate(['🔔', '⏰'], el, 8)
    }
  }

  async function toggle(todo: Item<TodoData>, el?: Element | null) {
    if (await run(() => api.updateItem(todo.id, { ...todo.data, done: !todo.data.done }))) {
      if (!todo.data.done) celebrate(['✅', '✨', '🎉'], el, 10)
      todos.reload()
    }
  }

  return (
    <section className="card">
      <form className="form inline-form" onSubmit={add}>
        <Field label={t('New to-do')} value={text} onChange={(e) => setText(e.target.value)} required maxLength={80} placeholder={t('Book the cinema tickets')} autoFocus={focus} />
        <Segmented label={t('Who')} value={assignee} onChange={setAssignee} options={whoOptions(space)} />
        {withDate ? (
          <div className="due-fields">
            <Field label={`📅 ${t('Date')}`} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            <Field label={`⏰ ${t('Time (optional)')}`} type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} />
            <button type="button" className="link-button" onClick={() => setWithDate(false)}>
              {t('No date')}
            </button>
          </div>
        ) : (
          <button type="button" className="button small" onClick={() => setWithDate(true)}>
            📅 {t('Add date & time')}
          </button>
        )}
        {withDate && <p className="muted small">🔔 {t('You will both get a reminder at that time (or 9 am if no time).')}</p>}
        <button className="button primary small" disabled={busy}>
          {t('Add')}
        </button>
      </form>
      {list.length === 0 ? (
        <p className="muted small">{t('Nothing to do. Enjoy it!')}</p>
      ) : (
        <ul className="list todos">
          {list.map((todo) => {
            const due = dueLabel(todo.data, today)
            return (
              <li key={todo.id} className={todo.data.done ? 'done' : ''}>
                <input
                  type="checkbox"
                  className="todo-check"
                  checked={todo.data.done}
                  onChange={(e) => toggle(todo, e.currentTarget)}
                  aria-label={todo.data.text}
                />
                <button className="todo-text" onClick={() => setEditing(todo)}>
                  <span>{todo.data.text}</span>
                  <span className="muted small">
                    {whoName(space, todo.data.assignee)}
                    {due && (
                      <span className={due.overdue ? 'due-chip overdue' : due.soon ? 'due-chip soon' : 'due-chip'}>
                        {todo.data.dueTime ? '⏰' : '📅'} {due.text}
                      </span>
                    )}
                  </span>
                </button>
                {partner && !todo.data.done && (todo.data.assignee === partner.id || todo.data.assignee === 'both') && (
                  <button
                    className={Date.now() - (reminded[todo.id] ?? 0) < REMIND_GAP ? 'icon-button todo-remind sent' : 'icon-button todo-remind'}
                    onClick={(e) => remind(todo, e.currentTarget)}
                    disabled={busy || Date.now() - (reminded[todo.id] ?? 0) < REMIND_GAP}
                    aria-label={t('Remind {name}', { name: partner.displayName })}
                    title={t('Remind {name}', { name: partner.displayName })}
                  >
                    {Date.now() - (reminded[todo.id] ?? 0) < REMIND_GAP ? '✓' : '🔔'}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {error && <p className="error">{error}</p>}
      {editing && <TodoSheet space={space} item={editing} onClose={closeEdit} onSaved={todos.reload} />}
    </section>
  )
}

/** Change a to-do: its words, who it's for, and its date and time (or remove them). */
function TodoSheet(props: { space: Space; item: Item<TodoData>; onClose: () => void; onSaved: () => void }) {
  const d = props.item.data
  const [text, setText] = useState(d.text)
  const [assignee, setAssignee] = useState(d.assignee)
  const [dueDate, setDueDate] = useState(d.dueDate ?? '')
  const [dueTime, setDueTime] = useState(d.dueTime ?? '')
  const { busy, error, run, setError } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return setError(t('Write what needs doing.'))
    const data: TodoData = { ...d, text: text.trim(), assignee, dueDate: dueDate || null, dueTime: dueDate && dueTime ? dueTime : null }
    if (await run(() => api.updateItem(props.item.id, data))) {
      props.onSaved()
      props.onClose()
    }
  }

  async function remove() {
    if (await run(() => api.removeItem(props.item.id))) {
      props.onSaved()
      props.onClose()
    }
  }

  return (
    <Sheet title={t('Edit to-do')} onClose={props.onClose}>
      <form className="form" onSubmit={save}>
        <Field label={t('To-do')} value={text} onChange={(e) => setText(e.target.value)} maxLength={80} />
        <Segmented label={t('Who')} value={assignee} onChange={setAssignee} options={whoOptions(props.space)} />
        <div className="due-fields">
          <Field label={`📅 ${t('Date')}`} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          <Field label={`⏰ ${t('Time (optional)')}`} type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} disabled={!dueDate} />
        </div>
        {dueDate && (
          <button type="button" className="link-button" onClick={() => { setDueDate(''); setDueTime('') }}>
            {t('Remove date & time')}
          </button>
        )}
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        <button type="button" className="button danger" onClick={remove} disabled={busy}>
          {t('Delete')}
        </button>
      </form>
    </Sheet>
  )
}
