import { Skeleton } from '../../components/Skeleton'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Avatar } from '../avatar/Avatar'
import { useShareDefault } from '../more/ShareToChatCard'
import { avatarOf, personEmoji, type AvatarData } from '../avatar/avatarLogic'
import { Field } from '../../components/Field'
import { PhotoViewer } from '../../components/PhotoViewer'
import { RemovableThumb } from '../../components/RemovableThumb'
import { usePhotoPicker } from '../../components/PhotoPicker'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { appLocale, t } from '../../lib/i18n'
import { takeIntent } from '../../lib/intent'
import { celebrate } from '../../lib/motion'
import { usePhotoUrl } from '../../lib/photos'
import type { Item, ISODate, Space } from '../../lib/types'
import type { PlaceData } from '../food/FoodScreen'
import { favourites, MAX_MEAL_PHOTOS, mealPhotos, weekByDay, mealsOn, nowClock, RATING_LABELS, RATINGS, SLOT_TIME, SLOTS, slotForClock, slotForTime, weekSummary, type MealLogData, type Slot } from './mealLogic'
import { ExpenseSheet } from '../money/MoneyScreen'
import { DEFAULT_BUDGET, type BudgetData, type ExpenseData } from '../../lib/money'

function addDays(day: ISODate, n: number): ISODate {
  const d = new Date(`${day}T12:00:00`)
  d.setDate(d.getDate() + n)
  return todayISO(d)
}

/** Monday to Sunday of the week this day is in. */
function weekOf(day: ISODate): ISODate[] {
  const d = new Date(`${day}T12:00:00`)
  const monday = addDays(day, -((d.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

/** `auto`: the meal was picked from the time of day, so it follows the time until I pick one myself. */
type Editing = { item: Item<MealLogData> | null; slot: Slot; date: ISODate; who?: string; auto?: boolean }

const SWIPE = 60

/** Breakfast, lunch, dinner, supper and snacks, side by side for the two of us, with photos. */
export function MealsDiary({ space }: { space: Space }) {
  const meals = useItems<MealLogData>('meal_log')
  const places = useItems<PlaceData>('place')
  const avatars = useItems<AvatarData>('avatar')
  const today = todayISO()
  const [day, setDayNow] = useState(today)
  const [dir, setDir] = useState<'left' | 'right' | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [viewing, setViewing] = useState<string[] | null>(null)
  /** "Add what I paid" was ticked: the spending form, filled in from the meal. */
  const [paying, setPaying] = useState<Partial<ExpenseData> | null>(null)
  const budgets = useItems<BudgetData>('budget')
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const swiped = useRef(false)
  const all = meals.data ?? []
  const list = mealsOn(all, day)
  const partner = space.members.find((m) => m.id !== space.me)
  const week = weekSummary(all, weekOf(day))
  const favs = favourites(all)

  // Quick add on Us opens straight into "what did you eat?"
  useEffect(() => {
    if (takeIntent('add-meal')) setEditing({ item: null, slot: slotForTime(), date: todayISO(), auto: true })
  }, [])

  /** Go to another day, sliding the way you swiped. */
  function setDay(next: ISODate) {
    if (next > today || next === day) return
    setDir(next < day ? 'right' : 'left')
    setDayNow(next)
  }

  const dayLabel =
    day === today
      ? t('Today')
      : day === addDays(today, -1)
        ? t('Yesterday')
        : new Date(`${day}T12:00:00`).toLocaleDateString(appLocale(), { weekday: 'short', day: 'numeric', month: 'short' })

  // Today at a glance: how many meals each of us had, how many together, what we loved.
  const ateBy = (id: string) => list.filter((m) => m.data.who === id || m.data.who === 'both').length
  const together = list.filter((m) => m.data.who === 'both').length
  const loved = list.find((m) => m.data.rating === 3)
  const myFace = avatarOf(avatars.data, space.me, 0, space.members.find((m) => m.id === space.me)?.gender)
  const theirFace = partner ? avatarOf(avatars.data, partner.id, 1, partner.gender) : null
  const first = partner?.displayName ?? ''

  return (
    <div className="stack">
      <section className="card meal-day">
        <div className="meal-day-nav">
          <button className="icon-button" onClick={() => setDay(addDays(day, -1))} aria-label={t('Previous day')}>
            ‹
          </button>
          <div className="meal-day-title">
            <strong>{dayLabel}</strong>
            <span className="muted small">{t('Swipe to change day')}</span>
          </div>
          <button className="icon-button" onClick={() => setDay(addDays(day, 1))} disabled={day >= today} aria-label={t('Next day')}>
            ›
          </button>
        </div>
        {list.length > 0 ? (
          <div className="meal-glance">
            <span>{personEmoji(space.members.find((m) => m.id === space.me)?.gender)} {t('You')} <strong>{ateBy(space.me)}</strong></span>
            {partner && (
              <span>
                {personEmoji(partner.gender)} {first} <strong>{ateBy(partner.id)}</strong>
              </span>
            )}
            {together > 0 && <span>💕 {t('{n} together', { n: together })}</span>}
            {loved && <span>😋 {t('Loved: {list}', { list: loved.data.text })}</span>}
          </div>
        ) : (
          <p className="muted small meal-glance-empty">{t('Nothing logged yet')}</p>
        )}
        {day !== today && (
          <button className="link-button" onClick={() => setDay(today)}>
            {t('Back to today')}
          </button>
        )}
        <button className="button primary log-meal" onClick={() => setEditing({ item: null, slot: slotForTime(), date: day, auto: true })}>
          ＋ {t('Log a meal')}
        </button>
      </section>

      {!meals.data && <Skeleton rows={4} card />}
      {meals.data && (
        <section
          key={day}
          className={`card meal-board${dir ? ` slide-${dir}` : ''}`}
          onPointerDown={(e) => {
            swipe.current = { x: e.clientX, y: e.clientY }
            swiped.current = false
          }}
          onPointerUp={(e) => {
            const s = swipe.current
            swipe.current = null
            if (!s) return
            const dx = e.clientX - s.x
            if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(e.clientY - s.y) * 1.5) {
              swiped.current = true
              setDay(addDays(day, dx > 0 ? -1 : 1))
            }
          }}
          onPointerCancel={() => (swipe.current = null)}
          // A swipe shouldn't also open the dish it ended on.
          onClickCapture={(e) => {
            if (swiped.current) {
              e.stopPropagation()
              swiped.current = false
            }
          }}
        >
          <div className="meal-cols-head">
            <span />
            <span className="meal-col-who">
              <span className="meal-face">
                <Avatar data={myFace} full={false} />
              </span>
              {t('Me')}
            </span>
            {partner && theirFace && (
              <span className="meal-col-who">
                <span className="meal-face">
                  <Avatar data={theirFace} full={false} />
                </span>
                {first}
              </span>
            )}
          </div>
          {SLOTS.map((slot) => {
            const items = list.filter((m) => m.data.slot === slot.id)
            const shared = items.filter((m) => m.data.who === 'both')
            const mine = items.filter((m) => m.data.who === space.me)
            const theirs = partner ? items.filter((m) => m.data.who === partner.id) : []
            const cell = (who: string, entries: Item<MealLogData>[]) => (
              <div className="meal-cell">
                {entries.map((m) => (
                  <MealChip key={m.id} m={m} onOpen={() => setEditing({ item: m, slot: m.data.slot, date: m.data.date })} onPhoto={() => setViewing(mealPhotos(m.data))} />
                ))}
                {entries.length === 0 && shared.length === 0 && (
                  <button className="meal-add" onClick={() => setEditing({ item: null, slot: slot.id, date: day, who })} aria-label={t('Add to {meal}', { meal: t(slot.label) })}>
                    ＋
                  </button>
                )}
              </div>
            )
            return (
              <div key={slot.id} className="meal-row">
                <div className="meal-row-label">
                  <span aria-hidden>{slot.emoji}</span>
                  <span>{t(slot.label)}</span>
                </div>
                {shared.length > 0 && (
                  <div className="meal-together">
                    {shared.map((m) => (
                      <MealChip key={m.id} m={m} together onOpen={() => setEditing({ item: m, slot: m.data.slot, date: m.data.date })} onPhoto={() => setViewing(mealPhotos(m.data))} />
                    ))}
                  </div>
                )}
                {(mine.length > 0 || theirs.length > 0 || shared.length === 0) && (
                  <div className={partner ? 'meal-cols' : 'meal-cols single'}>
                    {cell(space.me, mine)}
                    {partner && cell(partner.id, theirs)}
                  </div>
                )}
              </div>
            )
          })}
        </section>
      )}

      <section className="card meal-week">
        <h2>📅 {t('This week')}</h2>
        <div className="sleep-stats">
          <div>
            <strong>{week.meals}</strong>
            <span>{t('Meals')}</span>
          </div>
          <div>
            <strong>{week.together}</strong>
            <span>{t('Together')}</span>
          </div>
          <div>
            <strong>{week.days}/7</strong>
            <span>{t('Days logged')}</span>
          </div>
        </div>
        <WeekChart
          days={weekByDay(all, weekOf(day), [space.me, ...(partner ? [partner.id] : [])])}
          names={[t('Me'), ...(partner ? [partner.displayName] : [])]}
          today={today}
        />
        {favs.length > 0 && (
          <>
            <p className="muted small meal-fav-title">{t('Our go-to food')}</p>
            <div className="chips">
              {favs.map((f) => (
                <span key={f.text} className="chip">
                  {f.text} ×{f.count}
                </span>
              ))}
            </div>
          </>
        )}
      </section>

      {editing && (
        <MealSheet
          space={space}
          partnerName={partner?.displayName}
          editing={editing}
          places={(places.data ?? []).map((p) => p.data.name)}
          recent={[...new Set(all.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((m) => m.data.text))].slice(0, 30)}
          onClose={() => setEditing(null)}
          onSaved={(date) => {
            setDay(date)
            meals.reload()
          }}
          onPay={setPaying}
        />
      )}
      {paying && (
        <ExpenseSheet
          item={null}
          initial={paying}
          me={space.members.find((m) => m.id === space.me)!}
          partner={partner ?? null}
          currency={budgets.data?.[0]?.data.currency || DEFAULT_BUDGET.currency}
          onClose={() => setPaying(null)}
          onSaved={() => setPaying(null)}
        />
      )}
      {viewing && <PhotoViewer photoIds={viewing} start={0} onClose={() => setViewing(null)} />}
    </div>
  )
}

/** One dish: its first photo (with how many more), name, rating and place. Pops in when added. */
function MealChip({ m, together, onOpen, onPhoto }: { m: Item<MealLogData>; together?: boolean; onOpen: () => void; onPhoto: () => void }) {
  const photos = mealPhotos(m.data)
  return (
    <div className={together ? 'meal-chip together' : 'meal-chip'}>
      {photos.length > 0 && <MealThumb id={photos[0]} more={photos.length - 1} onOpen={onPhoto} />}
      <button className="meal-chip-text" onClick={onOpen}>
        <span className="meal-text">
          {together && '💕 '}
          {m.data.text}
          {m.data.rating > 0 && <span aria-label={t('Rating')}> {RATINGS[m.data.rating]}</span>}
        </span>
        {(m.data.time || m.data.place) && (
          <span className="muted small">
            {m.data.time && `🕐 ${m.data.time}`}
            {m.data.time && m.data.place && ' · '}
            {m.data.place && `📍 ${m.data.place}`}
          </span>
        )}
      </button>
    </div>
  )
}

function MealThumb({ id, more, onOpen }: { id: string; more: number; onOpen: () => void }) {
  const url = usePhotoUrl(id)
  return (
    <button className="meal-thumb" onClick={onOpen} aria-label={more ? t('Open {n} photos', { n: more + 1 }) : t('Open photo')}>
      {url ? <img src={url} alt="" /> : <span className="album-loading" />}
      {more > 0 && <span className="meal-thumb-more">+{more}</span>}
    </button>
  )
}

function MealSheet(props: {
  space: Space
  partnerName?: string
  editing: Editing
  places: string[]
  recent: string[]
  onClose: () => void
  onSaved: (date: ISODate) => void
  /** "Add what I paid": open the spending form with these filled in. */
  onPay: (expense: Partial<ExpenseData>) => void
}) {
  const { space, editing, onClose } = props
  const old = editing.item?.data
  const [slot, setSlotNow] = useState<Slot>(editing.slot)
  const [date, setDate] = useState(editing.date)
  // When we ate: now for today, else a usual time for that meal.
  const [time, setTimeNow] = useState(old?.time ?? (editing.date === todayISO() ? nowClock() : SLOT_TIME[editing.slot]))
  const slotPicked = useRef(!editing.auto)
  const timePicked = useRef(!!editing.item)
  const [pay, setPay] = useState(false)
  function setSlot(next: Slot) {
    slotPicked.current = true
    setSlotNow(next)
    // Another day: the usual time for that meal, until I set a time myself.
    if (!timePicked.current && date !== todayISO()) setTimeNow(SLOT_TIME[next])
  }
  function setTime(next: string) {
    timePicked.current = true
    setTimeNow(next)
    // Picked from the clock: the meal follows the time (13:00 → lunch) until I pick a meal myself.
    if (!slotPicked.current && next) setSlotNow(slotForClock(next))
  }
  const [text, setText] = useState(old?.text ?? '')
  const [who, setWho] = useState(old?.who ?? editing.who ?? 'both')
  const [place, setPlace] = useState(old?.place ?? '')
  const [rating, setRating] = useState<MealLogData['rating']>(old?.rating ?? 0)
  const [photoIds, setPhotoIds] = useState<string[]>(old ? mealPhotos(old) : [])
  const room = MAX_MEAL_PHOTOS - photoIds.length
  const picker = usePhotoPicker((ids) => setPhotoIds((now) => [...now, ...ids].slice(0, MAX_MEAL_PHOTOS)), { limit: room })
  const { busy, error, run } = useSubmit()
  const shareDefault = useShareDefault(space.me, 'shareMeals')
  const [shareChat, setShareChat] = useState(shareDefault)
  // My setting may load after the form opens: follow it until I change the box myself.
  const touched = useRef(false)
  useEffect(() => {
    if (!touched.current) setShareChat(shareDefault)
  }, [shareDefault])

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    const data: MealLogData = { date, slot, text: text.trim(), who, place: place.trim(), photoId: photoIds[0] ?? null, photoIds, rating, ...(time ? { time } : {}) }
    // Unticked: the server leaves it out of our chat.
    const created = shareChat ? data : { ...data, chat: false }
    if (await run(() => (editing.item ? api.updateItem(editing.item.id, data) : api.addItem('meal_log', created)))) {
      if (!editing.item) celebrate([SLOTS.find((s) => s.id === slot)!.emoji, '😋', '✨'], null, 14)
      props.onSaved(date)
      onClose()
      if (!editing.item && pay) props.onPay({ note: [text.trim(), place.trim() && `@ ${place.trim()}`].filter(Boolean).join(' '), category: 'Food', date })
    }
  }

  async function remove() {
    if (editing.item && window.confirm(t('Delete this meal?'))) {
      if (await run(() => api.removeItem(editing.item!.id))) {
        props.onSaved(date)
        onClose()
      }
    }
  }

  const people = [
    { id: 'both', label: `💕 ${t('Both of us')}` },
    { id: space.me, label: t('Me') },
    ...(props.partnerName ? [{ id: space.members.find((m) => m.id !== space.me)!.id, label: props.partnerName }] : []),
  ]

  return (
    <Sheet title={editing.item ? t('Edit meal') : t('What did we eat?')} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <div className="chips meal-slot-pick" role="radiogroup" aria-label={t('Meal')}>
          {SLOTS.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={slot === s.id} className={slot === s.id ? 'chip selected' : 'chip'} onClick={() => setSlot(s.id)}>
              {s.emoji} {t(s.label)}
            </button>
          ))}
        </div>
        <Field
          label={t('What was it?')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          required
          maxLength={80}
          placeholder={t('Chicken rice, kopi…')}
          list="meal-recent"
          autoFocus={!editing.item}
        />
        <datalist id="meal-recent">
          {props.recent.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
        <div className="field">
          <span className="field-label">{t('Who ate it?')}</span>
          <div className="chips" role="radiogroup" aria-label={t('Who ate it?')}>
            {people.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={who === p.id} className={who === p.id ? 'chip selected' : 'chip'} onClick={() => setWho(p.id)}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <Field label={t('Where (optional)')} value={place} onChange={(e) => setPlace(e.target.value)} maxLength={50} placeholder={t('Home, the corner kopitiam…')} list="meal-places" />
        <datalist id="meal-places">
          {[t('At home'), ...props.places].map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        <div className="field">
          <span className="field-label">{t('How was it?')}</span>
          <div className="chips" role="radiogroup" aria-label={t('How was it?')}>
            {([3, 2, 1] as const).map((r) => (
              <button key={r} type="button" role="radio" aria-checked={rating === r} className={rating === r ? 'chip selected meal-rate' : 'chip meal-rate'} onClick={() => setRating(rating === r ? 0 : r)}>
                {RATINGS[r]} {t(RATING_LABELS[r])}
              </button>
            ))}
          </div>
        </div>
        {photoIds.length > 0 && (
          <div className="meal-gallery">
            <div className="gallery">
              {photoIds.map((id) => (
                <RemovableThumb key={id} id={id} onRemove={() => setPhotoIds((ids) => ids.filter((x) => x !== id))} />
              ))}
            </div>
          </div>
        )}
        <div className="meal-photo-row">
          {room > 0 && (
            <button type="button" className="button" onClick={picker.pick} disabled={picker.busy}>
              📷 {picker.status ?? (photoIds.length ? t('Add more photos') : t('Add photos'))}
            </button>
          )}
          {photoIds.length > 0 && <span className="muted small">📷 {photoIds.length}/{MAX_MEAL_PHOTOS}</span>}
          {picker.element}
        </div>
        {picker.error && <p className="error">{picker.error}</p>}
        <div className="two-col">
          <Field label={t('Day')} type="date" value={date} max={todayISO()} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <Field label={t('Time')} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
        {!editing.item && (
          <label className="check">
            <input type="checkbox" checked={shareChat} onChange={(e) => {
                touched.current = true
                setShareChat(e.target.checked)
              }} />
            💬 {t('Also share in chat')}
          </label>
        )}
        {!editing.item && (
          <label className="check">
            <input type="checkbox" checked={pay} onChange={(e) => setPay(e.target.checked)} />
            💸 {t('Add what I paid (opens spending)')}
          </label>
        )}
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy || picker.busy || !text.trim()}>
          {busy ? t('Saving…') : editing.item ? t('Save') : t('Add')}
        </button>
        {editing.item && (
          <button type="button" className="button danger" onClick={remove} disabled={busy}>
            {t('Delete')}
          </button>
        )}
      </form>
    </Sheet>
  )
}

/** Meals each of us had on each day of the week: two thin bars a day, on one scale (up to 4 meals). */
function WeekChart({ days, names, today }: { days: { day: ISODate; counts: number[] }[]; names: string[]; today: ISODate }) {
  const max = Math.max(4, ...days.flatMap((d) => d.counts))
  return (
    <div className="meal-chart">
      <div className="meal-chart-legend" aria-hidden>
        {names.map((n, i) => (
          <span key={n}>
            <i className={`s${i}`} /> {n}
          </span>
        ))}
      </div>
      <div className="meal-chart-days" role="table" aria-label={t('Meals each day this week')}>
        {days.map((d) => {
          const label = new Date(`${d.day}T12:00:00`).toLocaleDateString(appLocale(), { weekday: 'narrow' })
          return (
            <div key={d.day} className={d.day === today ? 'meal-chart-day today' : d.day > today ? 'meal-chart-day future' : 'meal-chart-day'} role="row" title={`${d.day}: ${d.counts.map((c, i) => `${names[i]} ${c}`).join(', ')}`}>
              <div className="meal-chart-bars">
                {d.counts.map((c, i) => (
                  <span key={i} className={`s${i}`} style={{ height: `${(c / max) * 100}%` }} role="cell" aria-label={`${names[i]} ${c}`} />
                ))}
              </div>
              <span className="meal-chart-label">{label}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
