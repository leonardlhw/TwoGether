import { ShareInChat } from '../../components/ShareInChat'
import { shareDay } from '../../lib/shareChat'
import { useCallback, useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { Field } from '../../components/Field'
import { STATUS_PRESETS, suggestStatus } from '../status/statusLogic'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { formatDate, todayISO } from '../../lib/dates'
import { eventsOn, freeTogether, toHHMM, toMinutes, type EventData } from '../../lib/freeTime'
import { useItems } from '../../lib/hooks'
import { getLang, t } from '../../lib/i18n'
import type { ISODate, Item, Member, Space } from '../../lib/types'
import { parseIcs } from '../../lib/ics'
import type { BucketData } from '../bucket/BucketScreen'
import type { SwipeData } from '../match/matchLogic'
import { ideaFor } from './dateIdea'
import { StatusCard } from '../status/StatusCard'

const HOUR_PX = 52

function addDays(date: ISODate, days: number): ISODate {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Monday of the week that `date` is in. */
function weekStart(date: ISODate): ISODate {
  const [y, m, d] = date.split('-').map(Number)
  const weekday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7 // Monday = 0
  return addDays(date, -weekday)
}

function weekdayShort(date: ISODate): string {
  const [y, m, d] = date.split('-').map(Number)
  const i = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return getLang() === 'zh' ? ['日', '一', '二', '三', '四', '五', '六'][i] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i]
}

/** Puts overlapping events side by side: each gets a lane and the number of lanes in its group. */
function layoutLanes<T extends { data: EventData }>(items: T[]): { item: T; lane: number; lanes: number }[] {
  const sorted = [...items].sort((a, b) => toMinutes(a.data.start) - toMinutes(b.data.start))
  const out: { item: T; lane: number; lanes: number }[] = []
  let group: { item: T; lane: number; lanes: number }[] = []
  let groupEnd = -1
  let laneEnds: number[] = []
  const close = () => {
    const lanes = Math.max(1, laneEnds.length)
    group.forEach((g) => (g.lanes = lanes))
    out.push(...group)
    group = []
    laneEnds = []
  }
  for (const item of sorted) {
    const s = toMinutes(item.data.start)
    const e = Math.max(toMinutes(item.data.end), s + 15)
    if (s >= groupEnd) close()
    let lane = laneEnds.findIndex((end) => end <= s)
    if (lane === -1) lane = laneEnds.push(e) - 1
    else laneEnds[lane] = e
    group.push({ item, lane, lanes: 1 })
    groupEnd = Math.max(groupEnd, e)
  }
  close()
  return out
}

type Draft = { item?: Item<EventData>; start: string; who: string; date: ISODate }

export function Timetable({ space }: { space: Space }) {
  const today = todayISO()
  const events = useItems<EventData>('event')
  const [date, setDate] = useState(today)
  const [draft, setDraft] = useState<Draft | null>(null)
  const close = useCallback(() => setDraft(null), [])
  const all = events.data ?? []
  const day = eventsOn(all, date)
  const free = freeTogether(all.map((e) => e.data), date)
  const me = space.members.find((m) => m.id === space.me)!
  const partner = space.members.find((m) => m.id !== space.me) ?? null
  const bucket = useItems<BucketData>('bucket')
  const swipes = useItems<SwipeData>('swipe')
  // Today, only what's left of the day (from the next half hour).
  const nowNext = Math.ceil((new Date().getHours() * 60 + new Date().getMinutes()) / 30) * 30
  const ahead = date === today ? free.map((f) => ({ ...f, start: toHHMM(Math.max(toMinutes(f.start), nowNext)) })).filter((f) => toMinutes(f.start) < toMinutes(f.end)) : free
  const longSlot = partner && date >= today ? ahead.find((f) => toMinutes(f.end) - toMinutes(f.start) >= 120) : undefined
  const idea = longSlot ? ideaFor(date, longSlot, bucket.data ?? [], swipes.data ?? [], space.me, partner?.id) : null
  const { busy: planning, run: runPlan } = useSubmit()

  async function planIdea() {
    if (!idea || !longSlot) return
    const end = toHHMM(Math.min(toMinutes(longSlot.start) + 120, toMinutes(longSlot.end)))
    const data: EventData = { title: `${idea.emoji} ${t(idea.title)}`, date, start: longSlot.start, end, who: 'both', repeat: 'none', until: null }
    if (await runPlan(() => api.addItem('event', data))) events.reload()
  }

  return (
    <>
      {/* The same status as on Us ("In a meeting until 3 pm"), right where the plans are. */}
      <StatusCard space={space} />
      <WeekStrip date={date} today={today} events={all} onPick={setDate} />

      <section className="card tt-card">
        <div className="tt-head">
          <div>
            <p className="tt-day">
              {date === today ? t('Today') : date === addDays(today, 1) ? t('Tomorrow') : date === addDays(today, -1) ? t('Yesterday') : weekdayShort(date)}
              <span className="muted"> · {formatDate(date, today)}</span>
            </p>
            <p className="muted small">
              {free.length
                ? t('Free together: {slots}', { slots: free.map((f) => `${f.start}–${f.end}`).join(', ') })
                : t('No free time together between 08:00 and 23:00.')}
            </p>
          </div>
          <button className="button small primary" onClick={() => setDraft({ start: '09:00', who: space.me, date })}>
            {t('+ Add')}
          </button>
        </div>

        <div className="tt-legend">
          <span>
            <i className="tt-dot me" /> {t('Me')}
          </span>
          {partner && (
            <span>
              <i className="tt-dot partner" /> {partner.displayName}
            </span>
          )}
          {partner && (
            <span>
              <i className="tt-dot both" /> {t('Both of us')}
            </span>
          )}
          <span>
            <i className="tt-dot free" /> {t('Free together')}
          </span>
        </div>

        <DayView
          date={date}
          today={today}
          day={day}
          free={free}
          me={me}
          partner={partner}
          onAdd={(start, who) => setDraft({ start, who, date })}
          onEdit={(item) => setDraft({ item, start: item.data.start, who: item.data.who, date })}
        />
        {idea && longSlot && (
          <div className="tt-idea">
            <p className="small">
              💡 {t('Free {from}–{to}. How about:', { from: longSlot.start, to: longSlot.end })} <strong>{idea.emoji} {t(idea.title)}</strong>
              <span className="muted">
                {' '}
                · {idea.from === 'match' ? t('you both liked it') : idea.from === 'bucket' ? t('from our bucket list') : t('an idea')}
              </span>
            </p>
            <button className="button small" onClick={planIdea} disabled={planning}>
              {t('Plan it')}
            </button>
          </div>
        )}
        <p className="muted small tt-hint">{t('Tap an empty spot to add a plan there. Tap a plan to change it.')}</p>
        <IcsImport me={space.me} existing={all} onDone={events.reload} />
      </section>

      {draft && (
        <Sheet title={draft.item ? t('Edit plan') : t('Add a plan')} onClose={close}>
          <EventForm
            space={space}
            draft={draft}
            onDone={() => {
              setDraft(null)
              events.reload()
            }}
          />
        </Sheet>
      )}
    </>
  )
}

function WeekStrip(props: { date: ISODate; today: ISODate; events: Item<EventData>[]; onPick: (d: ISODate) => void }) {
  const monday = weekStart(props.date)
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  return (
    <section className="card week">
      <div className="week-nav">
        <button className="icon-button" onClick={() => props.onPick(addDays(props.date, -7))} aria-label={t('Previous week')}>
          ‹
        </button>
        <span className="small muted">
          {weekStart(props.today) === monday
            ? t('This week')
            : `${formatDate(days[0], props.today, { relative: false })} – ${formatDate(days[6], props.today, { relative: false })}`}
        </span>
        {props.date !== props.today ? (
          <button className="button small" onClick={() => props.onPick(props.today)}>
            {t('Today')}
          </button>
        ) : (
          <span className="week-spacer" />
        )}
        <button className="icon-button" onClick={() => props.onPick(addDays(props.date, 7))} aria-label={t('Next week')}>
          ›
        </button>
      </div>
      <div className="week-days">
        {days.map((d) => {
          const busy = eventsOn(props.events, d).length > 0
          return (
            <button
              key={d}
              className={['week-day', d === props.date && 'selected', d === props.today && 'today'].filter(Boolean).join(' ')}
              onClick={() => props.onPick(d)}
              aria-pressed={d === props.date}
            >
              <span className="week-name">{weekdayShort(d)}</span>
              <span className="week-num">{Number(d.slice(8))}</span>
              <span className={busy ? 'week-dot' : 'week-dot empty'} aria-hidden />
            </button>
          )
        })}
      </div>
    </section>
  )
}

function DayView(props: {
  date: ISODate
  today: ISODate
  day: Item<EventData>[]
  free: { start: string; end: string }[]
  me: Member
  partner: Member | null
  onAdd: (start: string, who: string) => void
  onEdit: (item: Item<EventData>) => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const starts = props.day.map((e) => toMinutes(e.data.start))
  const ends = props.day.map((e) => toMinutes(e.data.end))
  const fromH = Math.min(7, ...starts.map((m) => Math.floor(m / 60)))
  const toH = Math.min(24, Math.max(23, ...ends.map((m) => Math.ceil(m / 60))))
  const y = (minutes: number) => ((minutes - fromH * 60) / 60) * HOUR_PX
  const height = (toH - fromH) * HOUR_PX
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const isToday = props.date === props.today

  // Open on the current time today, otherwise on the first plan (or 8 am).
  useEffect(() => {
    const focus = isToday ? nowMin - 60 : (starts.length ? Math.min(...starts) - 30 : 8 * 60)
    scroller.current?.scrollTo({ top: Math.max(0, y(focus)) })
  }, [props.date]) // only when the day changes, not on every live update

  const columns = props.partner ? [props.me, props.partner] : [props.me]
  const both = props.day.filter((e) => e.data.who === 'both')

  function tapColumn(e: MouseEvent<HTMLDivElement>, who: string) {
    if (e.target !== e.currentTarget) return
    const rect = e.currentTarget.getBoundingClientRect()
    const minutes = fromH * 60 + ((e.clientY - rect.top) / HOUR_PX) * 60
    props.onAdd(toHHMM(Math.min(23 * 60, Math.floor(minutes / 30) * 30)), who)
  }

  return (
    <div className="tt-scroll" ref={scroller}>
      <div className="tt-columns-head" style={{ gridTemplateColumns: `44px repeat(${columns.length}, 1fr)` }}>
        <span />
        {columns.map((m) => (
          <span key={m.id} className={m.id === props.me.id ? 'tt-col-name me' : 'tt-col-name partner'}>
            {m.id === props.me.id ? t('Me') : m.displayName}
          </span>
        ))}
      </div>
      <div className="tt-grid" style={{ height, gridTemplateColumns: `44px repeat(${columns.length}, 1fr)` }}>
        <div className="tt-hours">
          {Array.from({ length: toH - fromH + 1 }, (_, i) => fromH + i).map((h) => (
            <span key={h} style={{ top: (h - fromH) * HOUR_PX }}>
              {String(h).padStart(2, '0')}:00
            </span>
          ))}
        </div>

        <div className="tt-area" style={{ gridColumn: `2 / span ${columns.length}` }}>
          {Array.from({ length: toH - fromH }, (_, i) => (
            <div key={i} className="tt-hour-line" style={{ top: i * HOUR_PX }} />
          ))}
          {props.partner &&
            props.free.map((f) => (
              <div key={f.start} className="tt-free" style={{ top: y(toMinutes(f.start)), height: y(toMinutes(f.end)) - y(toMinutes(f.start)) }}>
                {y(toMinutes(f.end)) - y(toMinutes(f.start)) >= 22 && <span>{t('Free together')}</span>}
              </div>
            ))}

          <div className="tt-cols" style={{ gridTemplateColumns: `repeat(${columns.length}, 1fr)` }}>
            {columns.map((m) => (
              <div key={m.id} className="tt-col" onClick={(e) => tapColumn(e, m.id)}>
                {layoutLanes(props.day.filter((e) => e.data.who === m.id)).map(({ item, lane, lanes }) => (
                  <EventBlock
                    key={item.id}
                    item={item}
                    kind={m.id === props.me.id ? 'me' : 'partner'}
                    top={y(toMinutes(item.data.start))}
                    height={y(toMinutes(item.data.end)) - y(toMinutes(item.data.start))}
                    left={`${(lane / lanes) * 100}%`}
                    width={`${100 / lanes}%`}
                    onEdit={props.onEdit}
                  />
                ))}
              </div>
            ))}
          </div>

          {layoutLanes(both).map(({ item, lane, lanes }) => (
            <EventBlock
              key={item.id}
              item={item}
              kind="both"
              top={y(toMinutes(item.data.start))}
              height={y(toMinutes(item.data.end)) - y(toMinutes(item.data.start))}
              left={`${(lane / lanes) * 100}%`}
              width={`${100 / lanes}%`}
              onEdit={props.onEdit}
            />
          ))}

          {isToday && nowMin >= fromH * 60 && nowMin <= toH * 60 && (
            <div className="tt-now" style={{ top: y(nowMin) }}>
              <span />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function EventBlock(props: {
  item: Item<EventData>
  kind: 'me' | 'partner' | 'both'
  top: number
  height: number
  left: string
  width: string
  onEdit: (item: Item<EventData>) => void
}) {
  const e = props.item.data
  const h = Math.max(props.height, 22)
  return (
    <button
      className={`tt-event ${props.kind}`}
      style={{ top: props.top, height: h, left: props.left, width: props.width }}
      onClick={() => props.onEdit(props.item)}
    >
      <strong>{e.title}</strong>
      {h >= 40 && (
        <span>
          {e.start}–{e.end}
          {e.repeat === 'weekly' && ' 🔁'}
        </span>
      )}
    </button>
  )
}

const DURATIONS = [30, 60, 90, 120, 180]

function EventForm({ space, draft, onDone }: { space: Space; draft: Draft; onDone: () => void }) {
  const item = draft.item
  const [title, setTitle] = useState(item?.data.title ?? '')
  const [start, setStart] = useState(draft.start)
  const [end, setEnd] = useState(item?.data.end ?? toHHMM(Math.min(toMinutes(draft.start) + 60, 23 * 60 + 59)))
  const [who, setWho] = useState(draft.who)
  const [repeat, setRepeat] = useState<'none' | 'weekly'>(item?.data.repeat ?? 'none')
  const [until, setUntil] = useState(item?.data.until ?? '')
  /** Status while it's on: a preset's index, -1 for none. Follows the name until I pick one myself. */
  const [statusPick, setStatusPick] = useState<number | null>(() => {
    if (!item) return null
    const s = item.data.status
    return s ? Math.max(-1, STATUS_PRESETS.findIndex((p) => p.text === s.text)) : -1
  })
  const suggested = suggestStatus(title)
  const statusIndex = statusPick ?? (suggested ? STATUS_PRESETS.indexOf(suggested) : -1)
  const { busy, error, run, setError } = useSubmit()
  const partner = space.members.find((m) => m.id !== space.me)

  function setDuration(minutes: number) {
    setEnd(toHHMM(Math.min(toMinutes(start) + minutes, 23 * 60 + 59)))
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (end <= start) {
      setError(t('The end time must be after the start time.'))
      return
    }
    const data: EventData = {
      title: title.trim(),
      date: item?.data.date ?? draft.date,
      start,
      end,
      who,
      repeat,
      until: repeat === 'weekly' && until ? until : null,
      // A status that isn't a preset (made before) stays as it was unless I change it.
      status:
        statusIndex >= 0
          ? { emoji: STATUS_PRESETS[statusIndex].emoji, text: STATUS_PRESETS[statusIndex].text, textZh: STATUS_PRESETS[statusIndex].zh }
          : statusPick === null && item?.data.status
            ? item.data.status
            : null,
    }
    if (await run(() => (item ? api.updateItem(item.id, data) : api.addItem('event', data)))) onDone()
  }

  async function remove() {
    if (!item) return
    const question = item.data.repeat === 'weekly' ? t('Delete "{name}" on every week?', { name: item.data.title }) : t('Delete "{name}"?', { name: item.data.title })
    if (window.confirm(question) && (await run(() => api.removeItem(item.id)))) onDone()
  }

  return (
    <form className="form" onSubmit={save}>
      <Field label={t('What')} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={50} placeholder={t('Class, work shift, gym…')} autoFocus={!item} />
      <div className="two-col">
        <Field label={t('From')} type="time" value={start} onChange={(e) => setStart(e.target.value)} required />
        <Field label={t('To')} type="time" value={end} onChange={(e) => setEnd(e.target.value)} required />
      </div>
      <div className="chips">
        {DURATIONS.map((d) => (
          <button key={d} type="button" className={toMinutes(end) - toMinutes(start) === d ? 'chip selected' : 'chip'} onClick={() => setDuration(d)}>
            {d < 60 ? t('{n} min', { n: d }) : t('{n} h', { n: d / 60 })}
          </button>
        ))}
      </div>
      <div className="field">
        <span className="field-label">{t('Who')}</span>
        <Segmented
          label={t('Who')}
          value={who}
          onChange={setWho}
          options={[
            { value: space.me, label: t('Me') },
            ...(partner ? [{ value: partner.id, label: partner.displayName }, { value: 'both', label: t('Both of us') }] : []),
          ]}
        />
      </div>
      <div className="field">
        <span className="field-label">{t('Repeat')}</span>
        <Segmented
          label={t('Repeat')}
          value={repeat}
          onChange={setRepeat}
          options={[
            { value: 'none', label: t('Just this day') },
            { value: 'weekly', label: t('Every {day}', { day: weekdayShort(item?.data.date ?? draft.date) }) },
          ]}
        />
      </div>
      <div className="field">
        <span className="field-label">🟣 {t('Status while it’s on')}</span>
        <div className="chips">
          <button type="button" className={statusIndex === -1 ? 'chip selected' : 'chip'} onClick={() => setStatusPick(-1)}>
            {t('None')}
          </button>
          {STATUS_PRESETS.map((p, i) => (
            <button type="button" key={p.text} className={statusIndex === i ? 'chip selected' : 'chip'} onClick={() => setStatusPick(i)}>
              {p.emoji} {t(p.text)}
            </button>
          ))}
        </div>
        <span className="field-hint">{who === 'both' ? t('Both of you show this status during the event.') : t('Shows as the status on Us and in chat during the event.')}</span>
      </div>
      {repeat === 'weekly' && (
        <Field label={t('Until (optional)')} type="date" value={until} onChange={(e) => setUntil(e.target.value)} min={item?.data.date ?? draft.date} hint={t('Leave empty to repeat every week.')} />
      )}
      {error && <p className="error">{error}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? t('Saving…') : item ? t('Save') : t('Add')}
      </button>
      {item && <ShareInChat share={{ kind: 'event', id: item.id, emoji: '📅', title: item.data.title, sub: `${shareDay(item.data.date)} ${item.data.start}–${item.data.end}`, tab: 'plan' }} />}
      {item && (
        <button type="button" className="button danger" onClick={remove} disabled={busy}>
          {t('Delete')}
        </button>
      )}
    </form>
  )
}

/** Import my classes or work shifts from a calendar file (.ics from Apple or Google Calendar). */
function IcsImport({ me, existing, onDone }: { me: string; existing: Item<EventData>[]; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [note, setNote] = useState<string | null>(null)
  const { busy, run } = useSubmit()

  async function read(file: File) {
    const today = todayISO()
    const list = parseIcs(await file.text(), me, today, addDays(today, 120))
    const key = (e: EventData) => `${e.title}|${e.date}|${e.start}|${e.who}`
    const have = new Set(existing.map((e) => key(e.data)))
    const fresh = list.filter((e) => !have.has(key(e))).slice(0, 200)
    if (!fresh.length) return setNote(list.length ? t('Everything in that file is already here.') : t('No timed plans found in that file.'))
    if (!window.confirm(t('Add {n} plans from {file}?', { n: fresh.length, file: file.name }))) return
    const ok = await run(async () => {
      for (const e of fresh) await api.addItem('event', e)
    })
    if (ok) {
      setNote(t('Added {n} plans ✓', { n: fresh.length }))
      onDone()
    }
  }

  return (
    <div className="tt-import">
      <button className="button small" onClick={() => input.current?.click()} disabled={busy}>
        📥 {busy ? t('Adding…') : t('Import from a calendar file (.ics)')}
      </button>
      <input
        ref={input}
        type="file"
        accept=".ics,text/calendar"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void read(f)
        }}
      />
      {note && <p className="muted small">{note}</p>}
    </div>
  )
}
