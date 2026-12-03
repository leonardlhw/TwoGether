import { ShareInChat } from '../../components/ShareInChat'
import { shareDay } from '../../lib/shareChat'
import { canDoOn, DAY_PRESETS, DAY_SHORT, daysLabel, type Days } from './bucketDays'
import { useCallback, useRef, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { usePhotoPicker } from '../../components/PhotoPicker'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { formatDate, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { celebrate, haptic } from '../../lib/motion'
import type { ISODate, Item } from '../../lib/types'
import type { MemoryData } from '../memories/MemoriesScreen'
import type { Tab } from '../Shell'

/** Something we want to do together, someday. Ticking it off (with photos) saves it as a Memory. */
export interface BucketData {
  title: string
  emoji: string
  category: string
  done: boolean
  doneOn: ISODate | null
  memoryId: string | null
  /** Only on certain days (e.g. church: Sundays). Empty or missing = any day. */
  days?: Days | null
  /** 'YYYY-MM' when we've picked it for that month. */
  thisMonth?: string | null
}

export const BUCKET_CATEGORIES = ['Date', 'Adventure', 'Travel', 'Food', 'Cozy', 'Learn']
const EMOJIS = ['💕', '🌅', '✈️', '🍝', '🎢', '🏕️', '🎨', '🎬', '🧁', '🌊', '🎤', '🧩']

/** Date ideas to add in one tap. */
export const DATE_IDEAS: { title: string; emoji: string; category: string }[] = [
  { title: 'Watch the sunrise together', emoji: '🌅', category: 'Adventure' },
  { title: 'Cook a 3-course dinner at home', emoji: '🍝', category: 'Food' },
  { title: 'Picnic in the park', emoji: '🧺', category: 'Date' },
  { title: 'Movie marathon with blanket fort', emoji: '🎬', category: 'Cozy' },
  { title: 'Take a pottery class', emoji: '🏺', category: 'Learn' },
  { title: 'Weekend trip somewhere new', emoji: '✈️', category: 'Travel' },
  { title: 'Karaoke night', emoji: '🎤', category: 'Date' },
  { title: 'Stargazing', emoji: '✨', category: 'Adventure' },
  { title: 'Try a cuisine we have never had', emoji: '🥢', category: 'Food' },
  { title: 'Theme park day', emoji: '🎢', category: 'Adventure' },
  { title: 'Bake a cake together', emoji: '🧁', category: 'Cozy' },
  { title: 'Beach day', emoji: '🌊', category: 'Travel' },
  { title: 'Paint each other portraits', emoji: '🎨', category: 'Cozy' },
  { title: 'Camping night', emoji: '🏕️', category: 'Adventure' },
]

export function bucketCounts(items: Item<BucketData>[] | null) {
  const list = items ?? []
  return { todo: list.filter((b) => !b.data.done).length, done: list.filter((b) => b.data.done).length }
}

export function BucketScreen({ goTo }: { goTo: (tab: Tab) => void }) {
  const bucket = useItems<BucketData>('bucket')
  const [title, setTitle] = useState('')
  const [emoji, setEmoji] = useState(EMOJIS[0])
  const [category, setCategory] = useState(BUCKET_CATEGORIES[0])
  const [days, setDays] = useState<Days>([])
  const [open, setOpen] = useState<Item<BucketData> | null>(null)
  const [drawn, setDrawn] = useState<Item<BucketData> | null>(null)
  const [rolling, setRolling] = useState<string | null>(null)
  const closeOpen = useCallback(() => setOpen(null), [])
  const { busy, error, run } = useSubmit()
  const all = [...(bucket.data ?? [])].reverse()
  const todo = all.filter((b) => !b.data.done)
  const done = all.filter((b) => b.data.done).sort((a, b) => (b.data.doneOn ?? '').localeCompare(a.data.doneOn ?? ''))
  const have = new Set(all.map((b) => b.data.title.toLowerCase()))
  const month = todayISO().slice(0, 7)
  const picked = todo.filter((b) => b.data.thisMonth === month)

  async function pickForMonth(b: Item<BucketData>, on: boolean) {
    if (await run(() => api.updateItem<BucketData>(b.id, { ...b.data, thisMonth: on ? month : null }))) bucket.reload()
  }

  async function add(data: Omit<BucketData, 'done' | 'doneOn' | 'memoryId'>) {
    if (!data.title.trim()) return
    if (await run(() => api.addItem<BucketData>('bucket', { ...data, title: data.title.trim(), done: false, doneOn: null, memoryId: null }))) {
      setTitle('')
      setDays([])
      bucket.reload()
    }
  }

  // Slot-machine style: flick through our ideas, then land on one.
  const rollTimer = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  function surprise(el: Element) {
    // Prefer things we can actually do today (no church on a Tuesday).
    const todayOk = todo.filter((b) => canDoOn(b.data.days))
    const pool = todayOk.length ? todayOk : todo
    if (!pool.length) return
    setDrawn(null)
    clearInterval(rollTimer.current)
    let n = 0
    rollTimer.current = setInterval(() => {
      setRolling(pool[Math.floor(Math.random() * pool.length)].data.title)
      haptic(5)
      if (++n >= 14) {
        clearInterval(rollTimer.current)
        const pick = pool[Math.floor(Math.random() * pool.length)]
        setRolling(null)
        setDrawn(pick)
        celebrate([pick.data.emoji, '✨', '💕'], el, 18)
      }
    }, 80)
  }

  return (
    <div className="stack">
      <section className="card hero bucket-hero">
        <span className="hero-emoji" aria-hidden>
          🪣
        </span>
        <h2>{t('Our bucket list')}</h2>
        <p className="muted">{t('{todo} to do · {done} done together', { todo: todo.length, done: done.length })}</p>
        <button className="button primary" onClick={(e) => surprise(e.currentTarget)} disabled={!todo.length || !!rolling}>
          🎲 {t('Surprise us')}
        </button>
        {(rolling || drawn) && (
          <div className={rolling ? 'draw rolling' : 'draw'}>
            {rolling ? (
              <p>{rolling}</p>
            ) : (
              drawn && (
                <>
                  <p className="eyebrow">{t("Let's do this")}</p>
                  <p className="draw-title">
                    {drawn.data.emoji} {drawn.data.title}
                  </p>
                  <div className="row center">
                    {drawn.data.thisMonth !== month && (
                      <button className="button small primary" onClick={() => pickForMonth(drawn, true).then(() => setDrawn(null))} disabled={busy}>
                        📌 {t('Do it this month')}
                      </button>
                    )}
                    <button className="button small" onClick={() => setOpen(drawn)}>
                      ✅ {t('We did it')}
                    </button>
                  </div>
                </>
              )
            )}
          </div>
        )}
      </section>

      <form
        className="card form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          add({ title, emoji, category, days })
        }}
      >
        <h2>{t('Add to our list')}</h2>
        <div className="emoji-row" role="radiogroup" aria-label={t('Emoji')}>
          {EMOJIS.map((x) => (
            <button key={x} type="button" role="radio" aria-checked={emoji === x} onClick={() => setEmoji(x)}>
              {x}
            </button>
          ))}
        </div>
        <Field label={t('Something to do together')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={t('See the northern lights')} />
        <div className="chips">
          {BUCKET_CATEGORIES.map((c) => (
            <button type="button" key={c} className={c === category ? 'chip selected' : 'chip'} onClick={() => setCategory(c)}>
              {t(c)}
            </button>
          ))}
        </div>
        <DayPicker value={days} onChange={setDays} />
        <button className="button primary" disabled={busy || !title.trim()}>
          + {t('Add')}
        </button>
        {error && <p className="error">{error}</p>}
        <details className="date-ideas">
          <summary>💡 {t('Need ideas? Tap to add')}</summary>
          <div className="chips">
            {DATE_IDEAS.filter((i) => !have.has(t(i.title).toLowerCase())).map((i) => (
              <button type="button" key={i.title} className="chip" onClick={() => add({ title: t(i.title), emoji: i.emoji, category: i.category })} disabled={busy}>
                {i.emoji} {t(i.title)}
              </button>
            ))}
          </div>
        </details>
      </form>

      {picked.length > 0 && (
        <section className="card bucket-month">
          <h2>📌 {t('This month')}</h2>
          <ul className="list bucket-list">
            {picked.map((b) => (
              <li key={b.id}>
                <button className="money-row" onClick={() => setOpen(b)}>
                  <span className="bucket-emoji" aria-hidden>
                    {b.data.emoji}
                  </span>
                  <div>
                    <p>{b.data.title}</p>
                  </div>
                </button>
                <button className="icon-button" onClick={() => pickForMonth(b, false)} aria-label={t('Not this month')} title={t('Not this month')}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2>{t('To do')}</h2>
        {todo.length === 0 ? (
          <p className="muted small">{t('Nothing yet. Add a dream or two!')}</p>
        ) : (
          <ul className="list bucket-list">
            {todo.map((b) => (
              <li key={b.id}>
                <button className="money-row" onClick={() => setOpen(b)}>
                  <span className="bucket-emoji" aria-hidden>
                    {b.data.emoji}
                  </span>
                  <div>
                    <p>
                      {b.data.title}
                      {b.data.thisMonth === month && <span className="tag">📌 {t('This month')}</span>}
                    </p>
                    <p className="muted small">
                      {t(b.data.category)}
                      {daysLabel(b.data.days) && (
                        <span className={canDoOn(b.data.days) ? 'day-chip today' : 'day-chip'}>
                          🗓️ {daysLabel(b.data.days)}
                          {canDoOn(b.data.days) ? ` · ${t('today works')}` : ''}
                        </span>
                      )}
                    </p>
                  </div>
                  <span className="chevron" aria-hidden>
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {done.length > 0 && (
        <section className="card">
          <h2>✅ {t('Done together')}</h2>
          <ul className="list bucket-list">
            {done.map((b) => (
              <li key={b.id}>
                <button className="money-row done" onClick={() => (b.data.memoryId ? goTo('memories') : setOpen(b))}>
                  <span className="bucket-emoji" aria-hidden>
                    {b.data.emoji}
                  </span>
                  <div>
                    <p>{b.data.title}</p>
                    <p className="muted small">
                      {b.data.doneOn && formatDate(b.data.doneOn)}
                      {b.data.memoryId && ` · 📸 ${t('In our memories')}`}
                    </p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {open && (
        <DoneSheet
          item={open}
          onClose={closeOpen}
          onChanged={() => {
            bucket.reload()
            setDrawn(null)
          }}
        />
      )}
    </div>
  )
}

/** Tick it off: add photos and a note, and it becomes a Memory. Or edit/delete it. */
function DoneSheet({ item, onClose, onChanged }: { item: Item<BucketData>; onClose: () => void; onChanged: () => void }) {
  const d = item.data
  const [photoIds, setPhotoIds] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [date, setDate] = useState(todayISO())
  const [title, setTitle] = useState(d.title)
  const [days, setDays] = useState<Days>(d.days ?? [])
  const { busy, error, run } = useSubmit()
  const changed = title.trim() !== d.title || (days ?? []).join() !== (d.days ?? []).join()
  const picker = usePhotoPicker((ids) => setPhotoIds((p) => [...p, ...ids]), { multiple: true, limit: 10 })

  async function did() {
    if (
      await run(async () => {
        const memory = await api.addItem<MemoryData>('memory', { title: `${d.emoji} ${title.trim() || d.title}`, date, place: '', note: note.trim(), photoIds })
        await api.updateItem<BucketData>(item.id, { ...d, title: title.trim() || d.title, days, done: true, doneOn: date, memoryId: memory.id })
      })
    ) {
      celebrate([d.emoji, '🎉', '💕', '✨'], null, 34)
      onChanged()
      onClose()
    }
  }

  async function undo() {
    if (await run(() => api.updateItem<BucketData>(item.id, { ...d, done: false, doneOn: null, memoryId: null }))) {
      onChanged()
      onClose()
    }
  }

  async function saveTitle() {
    if (await run(() => api.updateItem<BucketData>(item.id, { ...d, title: title.trim() || d.title, days }))) {
      onChanged()
      onClose()
    }
  }

  async function remove() {
    if (window.confirm(t('Remove this from our bucket list?')) && (await run(() => api.removeItem(item.id)))) {
      onChanged()
      onClose()
    }
  }

  return (
    <Sheet title={`${d.emoji} ${d.title}`} onClose={onClose}>
      <div className="form">
        {d.done ? (
          <>
            <p className="muted">{t('Done on {date}', { date: d.doneOn ? formatDate(d.doneOn) : '' })}</p>
            <button className="button" onClick={undo} disabled={busy}>
              ↩️ {t('Not done after all')}
            </button>
          </>
        ) : (
          <>
            <Field label={t('Name')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
            <DayPicker value={days} onChange={setDays} />
            <p className="field-label">✅ {t('Did it? Save it as a memory')}</p>
            <Field label={t('Date')} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <Field label={t('How was it? (optional)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
            <button type="button" className="button" onClick={picker.pick} disabled={picker.busy}>
              📷 {picker.busy ? (picker.status ?? t('Uploading…')) : photoIds.length === 1 ? t('1 photo added') : photoIds.length ? t('{n} photos added', { n: photoIds.length }) : t('Add photos')}
            </button>
            {picker.element}
            <button className="button primary" onClick={did} disabled={busy || picker.busy}>
              🎉 {t('We did it!')}
            </button>
            {changed && (
              <button className="button" onClick={saveTitle} disabled={busy}>
                {t('Save changes')}
              </button>
            )}
          </>
        )}
        {(error || picker.error) && <p className="error">{error ?? picker.error}</p>}
        <ShareInChat share={{ kind: 'bucket', id: item.id, emoji: d.emoji || '🪣', title: d.title, sub: d.done ? `✅ ${shareDay(d.doneOn)}` : t(d.category), tab: 'bucket' }} />
        <button className="button danger" onClick={remove} disabled={busy}>
          {t('Delete')}
        </button>
      </div>
    </Sheet>
  )
}

/** When can we do it? Presets (weekdays, Sundays only…) or pick the days. */
function DayPicker({ value, onChange }: { value: Days; onChange: (days: Days) => void }) {
  const toggle = (d: number) => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort())
  return (
    <div className="field">
      <span className="field-label">🗓️ {t('When can we do it?')}</span>
      <div className="chips">
        {DAY_PRESETS.map((p) => (
          <button
            type="button"
            key={p.label}
            className={p.days.join() === [...value].sort().join() ? 'chip selected' : 'chip'}
            onClick={() => onChange(p.days)}
          >
            {t(p.label)}
          </button>
        ))}
      </div>
      <div className="weekday-row" role="group" aria-label={t('Days')}>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <button type="button" key={d} aria-pressed={value.includes(d)} className={value.includes(d) ? 'weekday on' : 'weekday'} onClick={() => toggle(d)}>
            {t(DAY_SHORT[d])}
          </button>
        ))}
      </div>
    </div>
  )
}
