import { useState, type FormEvent } from 'react'
import { celebrate } from '../../lib/motion'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import type { Item, Space } from '../../lib/types'
import { Goals } from './Goals'
import { Timetable } from './Timetable'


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
      {section === 'goals' && <Goals space={space} />}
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

  async function toggle(todo: Item<TodoData>, el?: Element | null) {
    if (await run(() => api.updateItem(todo.id, { ...todo.data, done: !todo.data.done }))) {
      if (!todo.data.done) celebrate(['✅', '✨', '🎉'], el, 10)
      todos.reload()
    }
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
                <input type="checkbox" checked={todo.data.done} onChange={(e) => toggle(todo, e.currentTarget)} />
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
