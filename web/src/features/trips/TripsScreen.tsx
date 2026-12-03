import { ShareInChat } from '../../components/ShareInChat'
import { shareDay } from '../../lib/shareChat'
import { removeWithUndo } from '../../lib/toast'
import { useCallback, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { formatDate, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { DEFAULT_BUDGET, formatMoney, parseAmount, type BudgetData, type ExpenseData, type Split } from '../../lib/money'
import { celebrate } from '../../lib/motion'
import type { Item, Space } from '../../lib/types'
import { hasDates, mapsLink, PACKING_IDEAS, toHome, tripDays, tripPhase, tripPhotos, tripSortKey, type PackData, type TripData, type TripPlanData } from './tripLogic'
import { PhotoViewer } from '../../components/PhotoViewer'
import { usePhotoUrl } from '../../lib/photos'
import type { MemoryData } from '../memories/MemoriesScreen'

type TripExpense = ExpenseData & { tripId?: string | null }

function useCurrency() {
  const budgets = useItems<BudgetData>('budget')
  return budgets.data?.[0]?.data.currency || DEFAULT_BUDGET.currency
}

function phaseLabel(trip: TripData, today: string) {
  const p = tripPhase(trip, today)
  if (p.phase === 'someday') return t('Dates not set yet')
  if (p.phase === 'now' && p.dayOf === 1 && trip.startTime && new Date().toTimeString().slice(0, 5) < trip.startTime) return t('Today at {time}!', { time: trip.startTime })
  if (p.phase === 'upcoming') return p.inDays === 1 ? t('Tomorrow!') : t('In {n} days', { n: p.inDays })
  if (p.phase === 'now') return t('Day {d} of {n}', { d: p.dayOf, n: p.days })
  return t('Done ✓')
}

/** "3 Dec 8:30 – 7 Dec", or "No dates yet". */
function whenText(trip: TripData): string {
  if (!hasDates(trip)) return ''
  const at = (time?: string | null) => (time ? ` ${time}` : '')
  const end = trip.end || trip.start
  if (end === trip.start) return `${formatDate(trip.start)}${at(trip.startTime)}${trip.endTime ? ` – ${trip.endTime}` : ''}`
  return `${formatDate(trip.start)}${at(trip.startTime)} – ${formatDate(end)}${at(trip.endTime)}`
}

/** Our trips: a countdown, a day-by-day plan, a shared packing list and the trip budget. */
export function TripsScreen({ space }: { space: Space }) {
  const trips = useItems<TripData>('trip')
  const [open, setOpen] = useState<string | null>(null)
  const [editing, setEditing] = useState<Item<TripData> | 'new' | null>(null)
  const close = useCallback(() => setEditing(null), [])
  const today = todayISO()
  const list = [...(trips.data ?? [])].sort((a, b) => {
    const pa = tripPhase(a.data, today).phase === 'past'
    const pb = tripPhase(b.data, today).phase === 'past'
    return pa !== pb ? Number(pa) - Number(pb) : pa ? b.data.start.localeCompare(a.data.start) : tripSortKey(a.data).localeCompare(tripSortKey(b.data))
  })
  const trip = list.find((x) => x.id === open)

  if (trip) return <TripDetail space={space} trip={trip} onBack={() => setOpen(null)} onEdit={() => setEditing(trip)} editing={editing} closeEdit={close} reload={trips.reload} />

  return (
    <div className="stack">
      <button className="button primary" onClick={() => setEditing('new')}>
        ✈️ {t('Plan a new trip')}
      </button>
      {trips.data && list.length === 0 && (
        <section className="card empty-state">
          <span className="empty-emoji" aria-hidden>
            🧳
          </span>
          <p className="muted">{t('No trips yet. Where are we going next?')}</p>
        </section>
      )}
      {list.map((x) => {
        const p = tripPhase(x.data, today)
        return (
          <button key={x.id} className={`card trip-card ${p.phase}`} onClick={() => setOpen(x.id)}>
            <span className="trip-emoji" aria-hidden>
              {x.data.emoji}
            </span>
            <span className="trip-info">
              <strong>{x.data.name}</strong>
              <span className="muted small">
                {[x.data.destination, whenText(x.data)].filter(Boolean).join(' · ')}
              </span>
            </span>
            <span className={p.phase === 'now' ? 'trip-when now' : 'trip-when'}>{phaseLabel(x.data, today)}</span>
          </button>
        )
      })}
      {editing && <TripSheet item={editing === 'new' ? null : editing} onClose={close} onSaved={trips.reload} onCreated={(id) => setOpen(id)} />}
    </div>
  )
}

function TripDetail(props: { space: Space; trip: Item<TripData>; onBack: () => void; onEdit: () => void; editing: Item<TripData> | 'new' | null; closeEdit: () => void; reload: () => void }) {
  const { space, trip } = props
  const today = todayISO()
  const [view, setView] = useState<'plan' | 'pack' | 'money' | 'photos'>(() => (tripPhase(trip.data, today).phase === 'past' ? 'photos' : 'plan'))
  return (
    <div className="stack">
      <button className="back-link" onClick={props.onBack}>
        ‹ {t('All trips')}
      </button>
      <section className="card hero trip-hero">
        <span className="hero-emoji" aria-hidden>
          {trip.data.emoji}
        </span>
        <h2>{trip.data.name}</h2>
        <p className="muted">
          {trip.data.destination && (
            <>
              <a className="map-link" href={mapsLink(trip.data.destination)} target="_blank" rel="noreferrer noopener">
                📍 {trip.data.destination}
              </a>
              {hasDates(trip.data) && ' · '}
            </>
          )}
          {whenText(trip.data)}
        </p>
        <p className="trip-countdown">{phaseLabel(trip.data, today)}</p>
        <ShareInChat small share={{ kind: 'trip', id: trip.id, emoji: trip.data.emoji || '✈️', title: trip.data.name, sub: [trip.data.destination, hasDates(trip.data) ? `${shareDay(trip.data.start)} – ${shareDay(trip.data.end || trip.data.start)}` : ''].filter(Boolean).join(' · ') || undefined, tab: 'trips' }} />
        <button className="button small" onClick={props.onEdit}>
          {t('Edit trip')}
        </button>
      </section>
      <Segmented
        label={t('Trip')}
        value={view}
        onChange={setView}
        options={[
          { value: 'plan', label: t('Plan') },
          { value: 'pack', label: t('Packing') },
          { value: 'money', label: t('Budget') },
          { value: 'photos', label: t('Photos') },
        ]}
      />
      {view === 'plan' && <TripPlan trip={trip} />}
      {view === 'photos' && <TripAlbum trip={trip} />}
      {view === 'pack' && <Packing space={space} trip={trip} />}
      {view === 'money' && <TripMoney space={space} trip={trip} onEditBudget={props.onEdit} />}
      {props.editing && props.editing !== 'new' && <TripSheet item={props.editing} onClose={props.closeEdit} onSaved={props.reload} onDeleted={props.onBack} />}
    </div>
  )
}

function TripPlan({ trip }: { trip: Item<TripData> }) {
  const plans = useItems<TripPlanData>('trip_plan')
  const [adding, setAdding] = useState<string | null>(null)
  const [time, setTime] = useState('')
  const [text, setText] = useState('')
  const [place, setPlace] = useState('')
  const { busy, error, run } = useSubmit()
  const mine = (plans.data ?? []).filter((p) => p.data.tripId === trip.id)

  async function add(e: FormEvent, day: string) {
    e.preventDefault()
    if (!text.trim()) return
    if (await run(() => api.addItem<TripPlanData>('trip_plan', { tripId: trip.id, day, time, text: text.trim(), ...(place.trim() ? { place: place.trim() } : {}) }))) {
      setText('')
      setTime('')
      setPlace('')
      setAdding(null)
      plans.reload()
    }
  }

  // Plans without a day (or on a day no longer in the trip) show as ideas; with no dates, that's all.
  const days = tripDays(trip.data)
  const sections = [...(days.length === 0 || mine.some((p) => !days.includes(p.data.day)) ? [''] : []), ...days]

  return (
    <>
      {sections.map((day, i) => {
        const items = mine.filter((p) => (day ? p.data.day === day : !days.includes(p.data.day))).sort((a, b) => (a.data.time || '99').localeCompare(b.data.time || '99'))
        return (
          <section key={day || 'ideas'} className="card trip-day">
            <div className="card-head">
              <h2>
                {day ? (
                  <>
                    {t('Day {n}', { n: i + (sections[0] === '' ? 0 : 1) })} <span className="muted small">{formatDate(day)}</span>
                  </>
                ) : (
                  <>💡 {t('Ideas (no day yet)')}</>
                )}
              </h2>
              <button className="button small" onClick={() => setAdding(adding === day ? null : day)}>
                +
              </button>
            </div>
            {items.length === 0 && adding !== day && <p className="muted small">{t('Nothing planned yet.')}</p>}
            <ul className="list">
              {items.map((p) => (
                <li key={p.id}>
                  <div>
                    <p>
                      {p.data.time && <strong className="trip-time">{p.data.time} </strong>}
                      {p.data.text}
                    </p>
                    <a className="map-link small" href={mapsLink(p.data.place || p.data.text, trip.data.destination)} target="_blank" rel="noreferrer noopener">
                      📍 {p.data.place || t('Map')}
                    </a>
                  </div>
                  <button className="icon-button" onClick={() => removeWithUndo(p, p.data.text, plans.reload)} aria-label={t('Delete')}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
            {adding === day && (
              <form className="trip-add" onSubmit={(e) => add(e, day)}>
                <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label={t('Time (optional)')} />
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Snorkelling, dinner by the beach…')} aria-label={t('What')} autoFocus maxLength={80} />
                <input className="trip-place" value={place} onChange={(e) => setPlace(e.target.value)} placeholder={t('Where (optional, for Maps)')} aria-label={t('Where')} maxLength={80} />
                <button className="button primary small" disabled={busy || !text.trim()}>
                  {t('Add')}
                </button>
              </form>
            )}
            {error && <p className="error">{error}</p>}
          </section>
        )
      })}
    </>
  )
}

function Packing({ space, trip }: { space: Space; trip: Item<TripData> }) {
  const packs = useItems<PackData>('trip_pack')
  const [text, setText] = useState('')
  const { busy, run } = useSubmit()
  const mine = (packs.data ?? []).filter((p) => p.data.tripId === trip.id)
  const done = mine.filter((p) => p.data.done).length
  const have = new Set(mine.map((p) => p.data.text.toLowerCase()))
  const nameOf = (who: string) => (who === 'both' ? t('Both of us') : who === space.me ? t('Me') : (space.members.find((m) => m.id === who)?.displayName ?? ''))

  const add = (value: string) =>
    value.trim() && run(() => api.addItem<PackData>('trip_pack', { tripId: trip.id, text: value.trim(), done: false, who: 'both' })).then(() => {
      setText('')
      packs.reload()
    })

  async function toggle(p: Item<PackData>, el: Element) {
    if (await run(() => api.updateItem(p.id, { ...p.data, done: !p.data.done }))) {
      if (!p.data.done && done + 1 === mine.length) celebrate(['🧳', '✈️', '🎉'], null, 26)
      else if (!p.data.done) celebrate(['✅'], el, 6)
      packs.reload()
    }
  }

  const cycleWho = (p: Item<PackData>) => {
    const order = ['both', ...space.members.map((m) => m.id)]
    const next = order[(order.indexOf(p.data.who) + 1) % order.length]
    run(() => api.updateItem(p.id, { ...p.data, who: next })).then(packs.reload)
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>🧳 {t('Packing list')}</h2>
        <span className="muted small">{t('{a} / {b} packed', { a: done, b: mine.length })}</span>
      </div>
      {mine.length > 0 && (
        <div className="progress pack-progress">
          <span style={{ width: `${(done / mine.length) * 100}%` }} />
        </div>
      )}
      <form
        className="shop-add"
        onSubmit={(e) => {
          e.preventDefault()
          add(text)
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Add something to pack')} aria-label={t('Add something to pack')} maxLength={60} />
        <button className="button primary" disabled={busy || !text.trim()}>
          {t('Add')}
        </button>
      </form>
      <div className="chips pack-ideas">
        {PACKING_IDEAS.filter((i) => !have.has(t(i).toLowerCase())).map((i) => (
          <button key={i} type="button" className="chip" onClick={() => add(t(i))} disabled={busy}>
            + {t(i)}
          </button>
        ))}
      </div>
      <ul className="list shop-list">
        {mine.map((p) => (
          <li key={p.id}>
            <button className={p.data.done ? 'shop-item done' : 'shop-item'} onClick={(e) => toggle(p, e.currentTarget)} disabled={busy}>
              <span className="shop-box" aria-hidden>
                {p.data.done ? '✓' : ''}
              </span>
              <span className="shop-text">{p.data.text}</span>
            </button>
            <button className="chip who-chip" onClick={() => cycleWho(p)} title={t('Who packs it (tap to change)')}>
              {nameOf(p.data.who)}
            </button>
            <button className="icon-button" onClick={() => removeWithUndo(p, p.data.text, packs.reload)} aria-label={t('Delete')}>
              ×
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function TripMoney({ space, trip, onEditBudget }: { space: Space; trip: Item<TripData>; onEditBudget: () => void }) {
  const expenses = useItems<TripExpense>('expense')
  const currency = useCurrency()
  const [adding, setAdding] = useState(false)
  const mine = (expenses.data ?? []).filter((e) => e.data.tripId === trip.id).sort((a, b) => b.data.date.localeCompare(a.data.date))
  const spent = mine.reduce((s, e) => s + e.data.amount, 0)
  const budget = trip.data.budget
  const used = budget > 0 ? spent / budget : 0

  return (
    <section className="card">
      <div className="card-head">
        <h2>💸 {t('Trip budget')}</h2>
        <button className="button small" onClick={() => setAdding(true)}>
          + {t('Expense')}
        </button>
      </div>
      <p className="trip-spent">
        <strong>{formatMoney(spent, currency)}</strong>{' '}
        <span className="muted">{budget > 0 ? t('of {budget}', { budget: formatMoney(budget, currency) }) : t('spent')}</span>
      </p>
      {budget > 0 ? (
        <div className="bar big">
          <span className={used >= 1 ? 'over' : used >= 0.8 ? 'warn' : ''} style={{ width: `${Math.min(100, used * 100)}%` }} />
        </div>
      ) : (
        <button className="link-button" onClick={onEditBudget}>
          {t('Set a trip budget')}
        </button>
      )}
      <p className="muted small">{t('Trip expenses also show in Money, so the balance between us stays right.')}</p>
      <ul className="list">
        {mine.map((e) => (
          <li key={e.id}>
            <div>
              <p>{e.data.note || t(e.data.category)}</p>
              <p className="muted small">{formatDate(e.data.date)}</p>
            </div>
            <span className="num">
              {formatMoney(e.data.amount, currency)}
              {e.data.local && <small className="muted trip-local"> {formatMoney(e.data.local.amount, e.data.local.currency)}</small>}
            </span>
          </li>
        ))}
      </ul>
      {adding && <TripExpenseSheet space={space} trip={trip} currency={currency} onClose={() => setAdding(false)} onSaved={expenses.reload} />}
    </section>
  )
}

function TripExpenseSheet(props: { space: Space; trip: Item<TripData>; currency: string; onClose: () => void; onSaved: () => void }) {
  const { space } = props
  const partner = space.members.find((m) => m.id !== space.me)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  // A trip abroad: type it in their money; it's saved in ours (and the original kept).
  const foreign = props.trip.data.currency && props.trip.data.perHome ? { code: props.trip.data.currency, perHome: props.trip.data.perHome } : null
  const [inLocal, setInLocal] = useState(!!foreign)
  const typed = parseAmount(amount)
  const [paidBy, setPaidBy] = useState(space.me)
  const [split, setSplit] = useState<Split>(partner ? 'equal' : 'personal')
  const { busy, error, run, setError } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    const entered = parseAmount(amount)
    if (!entered) return setError(t('Enter an amount above zero.'))
    const local = foreign && inLocal ? { amount: entered, currency: foreign.code } : null
    const cents = local ? toHome(entered, foreign!.perHome) : entered
    const data: TripExpense = { amount: cents, note: note.trim() || props.trip.data.name, category: 'Travel', paidBy: split === 'personal' ? space.me : paidBy, split, date: todayISO(), tripId: props.trip.id, ...(local ? { local } : {}) }
    if (await run(() => api.addItem('expense', data))) {
      props.onSaved()
      props.onClose()
    }
  }

  return (
    <Sheet title={`${props.trip.data.emoji} ${t('Trip expense')}`} onClose={props.onClose}>
      <form className="form" onSubmit={save}>
        {foreign && (
          <Segmented
            label={t('Currency')}
            value={inLocal ? 'local' : 'home'}
            onChange={(v) => setInLocal(v === 'local')}
            options={[
              { value: 'local', label: foreign.code },
              { value: 'home', label: props.currency },
            ]}
          />
        )}
        <Field
          label={t('Amount ({currency})', { currency: foreign && inLocal ? foreign.code : props.currency })}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          autoFocus
          hint={foreign && inLocal && typed ? `≈ ${formatMoney(toHome(typed, foreign.perHome), props.currency)}` : undefined}
        />
        <Field label={t('What for')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder={t('Hotel, flights, dinner…')} />
        {partner && (
          <>
            <Segmented label={t('Who paid')} value={paidBy} onChange={setPaidBy} options={[{ value: space.me, label: t('Me') }, { value: partner.id, label: partner.displayName }]} />
            <Segmented
              label={t('Split')}
              value={split}
              onChange={setSplit}
              options={[
                { value: 'equal', label: t('Half each') },
                { value: 'other', label: t('For them') },
                { value: 'personal', label: t('Just mine') },
              ]}
            />
          </>
        )}
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
      </form>
    </Sheet>
  )
}

function TripSheet(props: { item: Item<TripData> | null; onClose: () => void; onSaved: () => void; onCreated?: (id: string) => void; onDeleted?: () => void }) {
  const d = props.item?.data
  const currency = useCurrency()
  const [name, setName] = useState(d?.name ?? '')
  const [emoji, setEmoji] = useState(d?.emoji ?? '✈️')
  const [destination, setDestination] = useState(d?.destination ?? '')
  const [start, setStart] = useState(d?.start || todayISO())
  const [end, setEnd] = useState(d?.end || d?.start || todayISO())
  const [noDates, setNoDates] = useState(!!d && !d.start)
  const [startTime, setStartTime] = useState(d?.startTime ?? '')
  const [endTime, setEndTime] = useState(d?.endTime ?? '')
  const [budget, setBudget] = useState(d?.budget ? String(d.budget / 100) : '')
  const [abroad, setAbroad] = useState(!!d?.currency)
  const [code, setCode] = useState(d?.currency ?? '')
  const [rate, setRate] = useState(d?.perHome ? String(d.perHome) : '')
  const { busy, error, run, setError } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError(t('Give the trip a name.'))
    if (!noDates && (!start || !end)) return setError(t('Pick both dates, or tick “No dates yet”.'))
    if (!noDates && (end < start || (end === start && startTime && endTime && endTime < startTime))) return setError(t('The trip ends before it starts.'))
    const perHome = Number(rate.replace(',', '.'))
    if (abroad && (!code.trim() || !(perHome > 0))) return setError(t('Add the currency and how much 1 {home} is there.', { home: currency }))
    const data: TripData = {
      name: name.trim(),
      emoji: emoji.trim() || '✈️',
      destination: destination.trim(),
      start: noDates ? '' : start,
      end: noDates ? '' : end,
      startTime: noDates ? null : startTime || null,
      endTime: noDates ? null : endTime || null,
      budget: budget.trim() ? (parseAmount(budget) ?? 0) : 0,
      currency: abroad ? code.trim().toUpperCase().slice(0, 6) : null,
      perHome: abroad ? perHome : null,
    }
    let id = props.item?.id
    if (
      await run(async () => {
        if (props.item) await api.updateItem(props.item.id, data)
        else id = (await api.addItem('trip', data)).id
      })
    ) {
      if (!props.item) celebrate(['✈️', '🧳', '🌴'], null, 24)
      props.onSaved()
      props.onClose()
      if (!props.item && id) props.onCreated?.(id)
    }
  }

  async function remove() {
    const id = props.item?.id
    if (
      id &&
      window.confirm(t('Delete this trip? Its plan and packing list go too; expenses stay in Money.')) &&
      (await run(async () => {
        const [plans, packs] = await Promise.all([api.listItems<TripPlanData>('trip_plan'), api.listItems<PackData>('trip_pack')])
        for (const x of [...plans, ...packs]) if (x.data.tripId === id) await api.removeItem(x.id)
        await api.removeItem(id)
      }))
    ) {
      props.onSaved()
      props.onClose()
      props.onDeleted?.()
    }
  }

  return (
    <Sheet title={props.item ? t('Edit trip') : t('Plan a new trip')} onClose={props.onClose}>
      <form className="form" onSubmit={save}>
        <div className="row habit-title-row">
          <Field label={t('Emoji')} value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={4} className="emoji-input" />
          <Field label={t('Trip name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t('Bali getaway')} />
        </div>
        <Field label={t('Where')} value={destination} onChange={(e) => setDestination(e.target.value)} maxLength={60} placeholder={t('Bali, Indonesia')} />
        <label className="check">
          <input type="checkbox" checked={noDates} onChange={(e) => setNoDates(e.target.checked)} />
          🗓️ {t('No dates yet')}
        </label>
        {!noDates && (
          <>
            <div className="due-fields">
              <Field label={t('From')} type="date" value={start} onChange={(e) => { setStart(e.target.value); if (end && e.target.value > end) setEnd(e.target.value) }} />
              <Field label={t('To')} type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
            </div>
            <div className="due-fields">
              <Field label={t('Leave at (optional)')} type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              <Field label={t('Back at (optional)')} type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          </>
        )}
        <Field label={t('Budget ({currency}, optional)', { currency })} value={budget} onChange={(e) => setBudget(e.target.value)} inputMode="decimal" />
        <label className="check">
          <input type="checkbox" checked={abroad} onChange={(e) => setAbroad(e.target.checked)} />
          💱 {t('They use another currency there')}
        </label>
        {abroad && (
          <div className="due-fields">
            <Field label={t('Currency')} value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} placeholder="JPY" />
            <Field label={t('1 {home} =', { home: currency })} value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" placeholder="33" hint={code.trim() ? code.trim().toUpperCase() : undefined} />
          </div>
        )}
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {props.item && (
          <button type="button" className="button danger" onClick={remove} disabled={busy}>
            {t('Delete')}
          </button>
        )}
      </form>
    </Sheet>
  )
}

/** Every photo from the trip's days (chat, moments, meals, memories), and a button to keep it all as a memory. */
function TripAlbum({ trip }: { trip: Item<TripData> }) {
  const chat = useItems<Record<string, unknown>>('chat')
  const moments = useItems<Record<string, unknown>>('moment')
  const meals = useItems<Record<string, unknown>>('meal_log')
  const memories = useItems<MemoryData>('memory')
  const plans = useItems<TripPlanData>('trip_plan')
  const [viewing, setViewing] = useState<number | null>(null)
  const { busy, error, run } = useSubmit()
  const byDate = (i: { data: Record<string, unknown>; createdAt: string }) => (typeof i.data.date === 'string' ? i.data.date : todayISO(new Date(i.createdAt)))
  const ids = tripPhotos(
    [
      { items: chat.data },
      { items: moments.data },
      { items: meals.data, day: byDate },
      { items: (memories.data ?? []).filter((m) => m.data.tripId !== trip.id) as unknown as { data: Record<string, unknown>; createdAt: string }[], day: byDate, many: true },
    ],
    trip.data.start,
    trip.data.end,
  )
  const saved = (memories.data ?? []).find((m) => m.data.tripId === trip.id)
  const phase = tripPhase(trip.data, todayISO())

  async function keep() {
    const done = (plans.data ?? []).filter((p) => p.data.tripId === trip.id).map((p) => p.data.text)
    const data: MemoryData = {
      title: `${trip.data.emoji} ${trip.data.name}`,
      date: trip.data.start,
      place: trip.data.destination,
      note: done.length ? done.slice(0, 12).join(' · ') : '',
      photoIds: ids.slice(0, 10),
      tripId: trip.id,
    }
    // Already saved: keep whatever I changed in Memories (title, note, place); just add new photos.
    const next: MemoryData = saved ? { ...saved.data, photoIds: [...new Set([...saved.data.photoIds, ...data.photoIds])].slice(0, 10) } : data
    if (await run(() => (saved ? api.updateItem(saved.id, next) : api.addItem('memory', data)))) {
      celebrate(['📸', '✈️', '💕'], null, 20)
      memories.reload()
    }
  }

  return (
    <section className="card trip-photos">
      <h2>📷 {t('Trip photos')}</h2>
      {!hasDates(trip.data) ? (
        <p className="muted small">{t('Add the trip’s dates and photos from those days will collect here.')}</p>
      ) : !chat.data || !moments.data || !meals.data || !memories.data ? (
        <p className="muted small">{t('Loading…')}</p>
      ) : ids.length === 0 ? (
        <p className="muted small">{phase.phase === 'upcoming' ? t('Photos you share during the trip will collect here.') : t('No photos from these days yet.')}</p>
      ) : (
        <div className="trip-album">
          {ids.map((id, i) => (
            <AlbumThumb key={id} id={id} onOpen={() => setViewing(i)} />
          ))}
        </div>
      )}
      {phase.phase !== 'upcoming' && phase.phase !== 'someday' && (
        <button className="button primary" onClick={keep} disabled={busy}>
          {saved ? `✓ ${t('Update the memory')}` : `💾 ${t('Save the trip as a memory')}`}
        </button>
      )}
      {error && <p className="error">{error}</p>}
      {viewing !== null && <PhotoViewer photoIds={ids} start={viewing} onClose={() => setViewing(null)} />}
    </section>
  )
}

function AlbumThumb({ id, onOpen }: { id: string; onOpen: () => void }) {
  const url = usePhotoUrl(id)
  return <button className="trip-album-photo" onClick={onOpen} aria-label={t('Open photo')} style={url ? { backgroundImage: `url(${url})` } : undefined} />
}
