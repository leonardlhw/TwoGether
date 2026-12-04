import { ShareInChat } from '../../components/ShareInChat'
import { shareDay } from '../../lib/shareChat'
import { removeWithUndo } from '../../lib/toast'
import { Skeleton } from '../../components/Skeleton'
import { useCallback, useRef, useState, type FormEvent } from 'react'
import { SwipeRow } from '../../components/SwipeRow'
import { celebrate, floatText } from '../../lib/motion'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useItems } from '../../lib/hooks'
import { appLocale, t } from '../../lib/i18n'
import type { Item, Space } from '../../lib/types'
import { Sheet } from '../../components/Sheet'
import { formatDate, todayISO, relativeDay } from '../../lib/dates'
import { takeIntent } from '../../lib/intent'
import { canEditTodo, canTick, EARLY, earlyLabel, inHistory, todoHistory, type HistoryEntry, alignToRepeat, doneForNow, dueLabel, isDone, REPEATS, sortTodos, tickRepeating, untickRepeating, type Repeat, type TodoData, type TodoStep } from './todoLogic'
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
  const [repeat, setRepeat] = useState<Repeat | ''>('')
  const [early, setEarly] = useState<number[]>([])
  const [editing, setEditing] = useState<Item<TodoData> | null>(null)
  const closeEdit = useCallback(() => setEditing(null), [])
  const { busy, error, run } = useSubmit()
  const today = todayISO()
  // Finished before today: out of the way, in the history at the bottom.
  const list = sortTodos((todos.data ?? []).filter((x) => !inHistory(x, today)), today)
  const history = todoHistory(todos.data ?? [])
  const [historyOpen, setHistoryOpen] = useState(false)

  async function add(e: FormEvent) {
    e.preventDefault()
    const date = withDate ? (repeat ? alignToRepeat(dueDate, repeat) : dueDate) : null
    const data: TodoData = {
      text: text.trim(),
      done: false,
      assignee,
      dueDate: date,
      dueTime: withDate && dueTime ? dueTime : null,
      repeat: withDate && repeat ? repeat : null,
      ...(withDate && dueTime && early.length ? { remindBefore: early } : {}),
    }
    if (await run(() => api.addItem<TodoData>('todo', data))) {
      setText('')
      setWithDate(false)
      setDueTime('')
      setEarly([])
      setRepeat('')
      todos.reload()
    }
  }

  const partner = space.members.find((m) => m.id !== space.me)
  const [reminded, setReminded] = useState<Record<string, number>>(readReminded)

  /** A to-do that includes my partner: send them a nudge in chat (which also pings their phone). */
  async function remind(todo: Item<TodoData>, el: Element) {
    if (!partner) return
    const due = dueLabel(todo.data, today)
    const first = partner.displayName
    const text = due
      ? t('⏰ {name}, a reminder: “{todo}” ({due})', { name: first, todo: todo.data.text, due: due.text })
      : t('⏰ {name}, a reminder: “{todo}”', { name: first, todo: todo.data.text })
    // `reminder` makes it show as a "⏰ Reminder" banner that opens the to-dos.
    if (await run(() => api.addItem('chat', { text, reminder: 'todo' }))) {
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

  const [undo, setUndo] = useState<Item<TodoData> | null>(null)
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  /** Swiped left: gone at once, with a few seconds to change your mind. */
  async function removeWithUndo(todo: Item<TodoData>) {
    if (await run(() => api.removeItem(todo.id))) {
      setUndo(todo)
      clearTimeout(undoTimer.current)
      undoTimer.current = setTimeout(() => setUndo(null), 5000)
      todos.reload()
    }
  }

  async function restore() {
    if (!undo) return
    const item = undo
    setUndo(null)
    if (await run(() => api.addItem<TodoData>('todo', item.data, item.visibility))) todos.reload()
  }

  async function toggle(todo: Item<TodoData>, el?: Element | null) {
    // A repeating to-do moves on to its next day, but shows as ticked for the rest of today.
    const wasDone = isDone(todo.data, today)
    const next = doneForNow(todo.data, today)
      ? untickRepeating(todo.data, today)
      : todo.data.repeat && !todo.data.done
        ? tickRepeating(todo.data, today)
        : { ...todo.data, done: !todo.data.done, doneAt: todo.data.done ? null : new Date().toISOString() }
    if (await run(() => api.updateItem(todo.id, next))) {
      if (todo.data.repeat && !wasDone) floatTextNext(el, next.dueDate)
      if (!wasDone) celebrate(['✅', '✨', '🎉'], el, 10)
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
            {dueTime && <EarlyPicker value={early} onChange={setEarly} />}
            <RepeatPicker value={repeat} onChange={setRepeat} />
            <button type="button" className="link-button" onClick={() => setWithDate(false)}>
              {t('No date')}
            </button>
          </div>
        ) : (
          <button type="button" className="button small" onClick={() => {
            setDueDate(todayISO()) // today now, even if the app stayed open since yesterday
            setWithDate(true)
          }}>
            📅 {t('Add date, time or repeat')}
          </button>
        )}
        {withDate && (
          <p className="muted small">
            🔔{' '}
            {assignee === 'both'
              ? t('You will both get a reminder at that time (or 9 am if no time).')
              : assignee === space.me
                ? t('Only you will get a reminder at that time (or 9 am if no time).')
                : t('Only {name} will get a reminder at that time (or 9 am if no time).', { name: partner?.displayName ?? '' })}
          </p>
        )}
        <button className="button primary small" disabled={busy}>
          {t('Add')}
        </button>
      </form>
      {!todos.data ? (
        <Skeleton />
      ) : list.length === 0 ? (
        <p className="muted small">{t('Nothing to do. Enjoy it!')}</p>
      ) : (
        <ul className="list todos">
          {list.map((todo) => {
            const forNow = doneForNow(todo.data, today)
            const done = todo.data.done || forNow
            const tickable = canTick(todo.data, space.me)
            // Ticked for today: say when it comes back, instead of showing tomorrow's as due.
            const due = forNow ? { text: t('Done today · next: {day}', { day: dueLabel(todo.data, today)?.text ?? '' }), overdue: false, soon: false } : dueLabel(todo.data, today)
            return (
              <li key={todo.id} className={done ? 'done swipeable' : 'swipeable'}>
               <SwipeRow
                right={tickable ? (done ? { icon: '↩️', label: t('Not done') } : { icon: '✅', label: t('Done') }) : undefined}
                left={canEditTodo(todo, space.me) ? { icon: '🗑', label: t('Delete') } : undefined}
                onRight={tickable ? () => toggle(todo, null) : undefined}
                onLeft={canEditTodo(todo, space.me) ? () => removeWithUndo(todo) : undefined}
               >
                <input
                  type="checkbox"
                  className="todo-check"
                  checked={done}
                  disabled={!tickable}
                  onChange={(e) => tickable && toggle(todo, e.currentTarget)}
                  aria-label={tickable ? todo.data.text : t('Only {name} can tick this', { name: whoName(space, todo.data.assignee) })}
                  title={tickable ? undefined : t('Only {name} can tick this', { name: whoName(space, todo.data.assignee) })}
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
                    {todo.data.repeat && <span className="due-chip repeat">🔁 {t(REPEATS.find((r) => r.value === todo.data.repeat)?.label ?? '')}</span>}
                    {!!todo.data.remindBefore?.length && todo.data.dueTime && (
                      <span className="due-chip">🔔 {[...todo.data.remindBefore].sort((a, b) => b - a).map(earlyLabel).join(', ')}</span>
                    )}
                    {!!todo.data.steps?.length && (
                      <span className={todo.data.steps.every((x) => x.done) ? 'due-chip steps all' : 'due-chip steps'}>
                        ☑️ {todo.data.steps.filter((x) => x.done).length}/{todo.data.steps.length}
                      </span>
                    )}
                  </span>
                </button>
                {partner && !done && (todo.data.assignee === partner.id || todo.data.assignee === 'both') && (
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
               </SwipeRow>
              </li>
            )
          })}
        </ul>
      )}
      {list.length > 0 && <p className="muted small swipe-hint">{t('Tip: swipe a to-do right to tick it off, left to delete.')}</p>}
      {history.length > 0 && (
        <button className="button small todo-history-toggle" onClick={() => setHistoryOpen((v) => !v)}>
          📜 {historyOpen ? t('Hide history') : t('Show history ({n})', { n: history.length })}
        </button>
      )}
      {historyOpen && <TodoHistory entries={history} space={space} onUndo={(x) => toggle(x)} busy={busy} />}
      {undo && (
        <div className="undo-toast" role="status">
          <span>🗑 {t('Deleted “{text}”', { text: undo.data.text })}</span>
          <button className="link-button" onClick={restore}>
            {t('Undo')}
          </button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {editing && <TodoSheet space={space} item={editing} onClose={closeEdit} onSaved={todos.reload} />}
    </section>
  )
}

/** Change a to-do: its words, who it's for, and its date and time (or remove them). */
function TodoSheet(props: { space: Space; item: Item<TodoData>; onClose: () => void; onSaved: () => void }) {
  const d = props.item.data
  /** Someone else's to-do (theirs, written by them): I can look, and take it over by changing who it's for. */
  const viewOnly = !canEditTodo(props.item, props.space.me)
  const [text, setText] = useState(d.text)
  const [assignee, setAssignee] = useState(d.assignee)
  // Changed to me or both of us: the rest opens up, like my own to-dos.
  const locked = viewOnly && !canTick({ assignee }, props.space.me)
  const tickable = canTick({ assignee }, props.space.me)
  const [dueDate, setDueDate] = useState(d.dueDate ?? '')
  const [dueTime, setDueTime] = useState(d.dueTime ?? '')
  const [repeat, setRepeat] = useState<Repeat | ''>(d.repeat ?? '')
  const [steps, setSteps] = useState<TodoStep[]>(d.steps ?? [])
  const [early, setEarly] = useState<number[]>(d.remindBefore ?? [])
  const [newStep, setNewStep] = useState('')
  const { busy, error, run, setError } = useSubmit()

  function addStep() {
    const text = newStep.trim()
    if (!text) return
    setSteps((list) => [...list, { text: text.slice(0, 80), done: false }])
    setNewStep('')
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return setError(t('Write what needs doing.'))
    // Repeating needs a start day: today if none was picked.
    const start = dueDate || (repeat ? todayISO() : '')
    const data: TodoData = {
      ...d,
      text: text.trim(),
      assignee,
      dueDate: start ? (repeat ? alignToRepeat(start, repeat) : start) : null,
      dueTime: start && dueTime ? dueTime : null,
      repeat: repeat || null,
      done: repeat ? false : d.done,
      steps: steps.length ? steps : undefined,
      remindBefore: start && dueTime && early.length ? early : undefined,
    }
    if (await run(() => api.updateItem(props.item.id, data))) {
      props.onSaved()
      props.onClose()
    }
  }

  /** Same as swiping it away: gone, with Undo for a few seconds. */
  async function remove() {
    if (await removeWithUndo(props.item, props.item.data.text, props.onSaved)) props.onClose()
  }

  return (
    <Sheet title={locked ? t('To-do') : t('Edit to-do')} onClose={props.onClose} dirty={assignee !== d.assignee ? true : undefined}>
      <form className="form" onSubmit={save}>
        {locked && <p className="note-box small">👀 {t('This one is for {name}. To change or tick it, set Who to you or both of you.', { name: whoName(props.space, d.assignee) })}</p>}
        {viewOnly && !locked && <p className="note-box small">✏️ {t('It will be yours to change too once you save.')}</p>}
        <Segmented label={t('Who')} value={assignee} onChange={setAssignee} options={whoOptions(props.space)} />
        <fieldset className="plain-fieldset" disabled={locked}>
        <Field label={t('To-do')} value={text} onChange={(e) => setText(e.target.value)} maxLength={80} />
        <div className="due-fields">
          <Field label={`📅 ${t('Date')}`} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          <Field label={`⏰ ${t('Time (optional)')}`} type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} disabled={!dueDate} />
        </div>
        {dueDate && dueTime && <EarlyPicker value={early} onChange={setEarly} />}
        <div className="field">
          <span className="field-label">☑️ {t('Checklist')}</span>
          {steps.length > 0 && (
            <ul className="todo-steps">
              {steps.map((step, i) => (
                <li key={i}>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={step.done}
                      disabled={!tickable}
                      onChange={(e) => setSteps((list) => list.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)))}
                    />
                    <span className={step.done ? 'step-done' : undefined}>{step.text}</span>
                  </label>
                  <button type="button" className="icon-button" onClick={() => setSteps((list) => list.filter((_, j) => j !== i))} aria-label={t('Remove {name}', { name: step.text })}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="todo-step-add">
            <input
              className="input"
              value={newStep}
              onChange={(e) => setNewStep(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addStep()
                }
              }}
              placeholder={t('Add a step…')}
              maxLength={80}
              aria-label={t('Add a step')}
            />
            <button type="button" className="button small" onClick={addStep} disabled={!newStep.trim()}>
              {t('Add')}
            </button>
          </div>
        </div>
        <RepeatPicker value={repeat} onChange={setRepeat} />
        {dueDate && !locked && (
          <button type="button" className="link-button" onClick={() => { setDueDate(''); setDueTime(''); setRepeat('') }}>
            {t('Remove date & time')}
          </button>
        )}
        </fieldset>
        {error && <p className="error">{error}</p>}
        {locked ? (
          <button type="button" className="button" onClick={props.onClose}>
            {t('Close')}
          </button>
        ) : (
          <>
            <button className="button primary" disabled={busy}>
              {busy ? t('Saving…') : t('Save')}
            </button>
            <ShareInChat share={{ kind: 'todo', id: props.item.id, emoji: '📝', title: props.item.data.text, sub: [shareDay(props.item.data.dueDate), props.item.data.dueTime].filter(Boolean).join(' ') || undefined, tab: 'plan' }} />
            {!viewOnly && (
              <button type="button" className="button danger" onClick={remove} disabled={busy}>
                {t('Delete')}
              </button>
            )}
          </>
        )}
      </form>
    </Sheet>
  )
}

function RepeatPicker({ value, onChange }: { value: Repeat | ''; onChange: (v: Repeat | '') => void }) {
  return (
    <label className="field">
      <span className="field-label">🔁 {t('Repeat')}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as Repeat | '')}>
        {REPEATS.map((r) => (
          <option key={r.value} value={r.value}>
            {t(r.label)}
          </option>
        ))}
      </select>
      {value && <span className="field-hint">{t('Tick it off and it comes back on its next day, with a reminder.')}</span>}
    </label>
  )
}

/** "Next: Mon 2 Dec" floats up from the box after ticking a repeating to-do. */
function floatTextNext(el: Element | null | undefined, day: string | null | undefined) {
  if (!day) return
  floatText(`🔁 ${t('Next: {day}', { day: relativeDay(day) ?? new Date(`${day}T12:00:00`).toLocaleDateString(appLocale(), { weekday: 'short', day: 'numeric', month: 'short' }) })}`, el ?? null)
}

/** Also remind me 1 hour, 30, 10 or 5 minutes before (pick any). */
function EarlyPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="field early-picker">
      <span className="field-label">🔔 {t('Also remind me before')}</span>
      <div className="chips">
        {EARLY.map((m) => {
          const on = value.includes(m)
          return (
            <button key={m} type="button" className={on ? 'chip selected' : 'chip'} aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== m) : [...value, m])}>
              {earlyLabel(m)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Finished to-dos, by day (newest first). A one-off can be put back on the list. */
function TodoHistory({ entries, space, onUndo, busy }: { entries: HistoryEntry[]; space: Space; onUndo: (x: Item<TodoData>) => void; busy: boolean }) {
  const days = new Map<string, HistoryEntry[]>()
  for (const e of entries.slice(0, 200)) {
    const day = todayISO(new Date(e.at))
    days.set(day, [...(days.get(day) ?? []), e])
  }
  const today = todayISO()
  return (
    <div className="todo-history">
      {[...days.entries()].map(([day, list]) => (
        <div key={day}>
          <p className="chore-group">{formatDate(day, today)}</p>
          <ul className="list">
            {list.map((e) => (
              <li key={e.todo.id + e.at} className="todo-history-row">
                <span>
                  ✅ <span className="done-text">{e.todo.data.text}</span>
                  <span className="muted small">
                    {' '}
                    · {new Date(e.at).toLocaleTimeString(appLocale(), { hour: 'numeric', minute: '2-digit' })} · {whoName(space, e.todo.data.assignee)}
                    {e.todo.data.repeat ? ' · 🔁' : ''}
                  </span>
                </span>
                {!e.todo.data.repeat && (
                  <button className="link-button small" onClick={() => onUndo(e.todo)} disabled={busy}>
                    {t('Not done')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
