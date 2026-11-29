import { Skeleton } from '../../components/Skeleton'
import { useEffect, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { PhotoViewer } from '../../components/PhotoViewer'
import { usePhotoPicker } from '../../components/PhotoPicker'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { takeIntent } from '../../lib/intent'
import { celebrate } from '../../lib/motion'
import { usePhotoUrl } from '../../lib/photos'
import type { Item, ISODate, Space } from '../../lib/types'
import type { PlaceData } from '../food/FoodScreen'
import { favourites, mealsOn, RATING_LABELS, RATINGS, SLOTS, slotForTime, weekSummary, type MealLogData, type Slot } from './mealLogic'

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

type Editing = { item: Item<MealLogData> | null; slot: Slot; date: ISODate }

/** Breakfast, lunch, dinner, supper and snacks: what we ate each day, with photos. */
export function MealsDiary({ space }: { space: Space }) {
  const meals = useItems<MealLogData>('meal_log')
  const places = useItems<PlaceData>('place')
  const today = todayISO()
  const [day, setDay] = useState(today)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const all = meals.data ?? []
  const list = mealsOn(all, day)
  const partner = space.members.find((m) => m.id !== space.me)
  const week = weekSummary(all, weekOf(day))
  const favs = favourites(all)

  // Quick add on Us opens straight into "what did you eat?"
  useEffect(() => {
    if (takeIntent('add-meal')) setEditing({ item: null, slot: slotForTime(), date: todayISO() })
  }, [])

  const whoLabel = (who: string) => (who === 'both' ? `💕 ${t('Together')}` : who === space.me ? t('Me') : (space.members.find((m) => m.id === who)?.displayName ?? ''))
  const dayLabel =
    day === today
      ? t('Today')
      : day === addDays(today, -1)
        ? t('Yesterday')
        : new Date(`${day}T12:00:00`).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })

  return (
    <div className="stack">
      <section className="card meal-day">
        <div className="meal-day-nav">
          <button className="icon-button" onClick={() => setDay(addDays(day, -1))} aria-label={t('Previous day')}>
            ‹
          </button>
          <div className="meal-day-title">
            <strong>{dayLabel}</strong>
            <span className="muted small">
              {list.length === 0
                ? t('Nothing logged yet')
                : list.length === 1
                  ? t('1 thing logged')
                  : t('{n} things logged', { n: list.length })}
            </span>
          </div>
          <button className="icon-button" onClick={() => setDay(addDays(day, 1))} disabled={day >= today} aria-label={t('Next day')}>
            ›
          </button>
        </div>
        {day !== today && (
          <button className="link-button" onClick={() => setDay(today)}>
            {t('Back to today')}
          </button>
        )}
      </section>

      {!meals.data && <Skeleton rows={4} card />}
      {meals.data && SLOTS.map((slot) => {
        const items = list.filter((m) => m.data.slot === slot.id)
        return (
          <section key={slot.id} className={items.length ? 'card meal-slot' : 'card meal-slot empty'}>
            <div className="meal-slot-head">
              <h2>
                <span aria-hidden>{slot.emoji}</span> {t(slot.label)}
              </h2>
              <button className="button small" onClick={() => setEditing({ item: null, slot: slot.id, date: day })} aria-label={t('Add to {meal}', { meal: t(slot.label) })}>
                + {t('Add')}
              </button>
            </div>
            {items.length > 0 && (
              <ul className="meal-list">
                {items.map((m) => (
                  <li key={m.id}>
                    {m.data.photoId && <MealThumb id={m.data.photoId} onOpen={() => setViewing(m.data.photoId)} />}
                    <button className="meal-entry" onClick={() => setEditing({ item: m, slot: m.data.slot, date: m.data.date })}>
                      <span className="meal-text">
                        {m.data.text}
                        {m.data.rating > 0 && <span aria-label={t('Rating')}> {RATINGS[m.data.rating]}</span>}
                      </span>
                      <span className="muted small">{[whoLabel(m.data.who), m.data.place && `📍 ${m.data.place}`].filter(Boolean).join(' · ')}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}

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
        />
      )}
      {viewing && <PhotoViewer photoIds={[viewing]} start={0} onClose={() => setViewing(null)} />}
    </div>
  )
}

function MealThumb({ id, onOpen }: { id: string; onOpen: () => void }) {
  const url = usePhotoUrl(id)
  return (
    <button className="meal-thumb" onClick={onOpen} aria-label={t('Open photo')}>
      {url ? <img src={url} alt="" /> : <span className="album-loading" />}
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
}) {
  const { space, editing, onClose } = props
  const old = editing.item?.data
  const [slot, setSlot] = useState<Slot>(editing.slot)
  const [date, setDate] = useState(editing.date)
  const [text, setText] = useState(old?.text ?? '')
  const [who, setWho] = useState(old?.who ?? 'both')
  const [place, setPlace] = useState(old?.place ?? '')
  const [rating, setRating] = useState<MealLogData['rating']>(old?.rating ?? 0)
  const [photoId, setPhotoId] = useState<string | null>(old?.photoId ?? null)
  const photo = usePhotoUrl(photoId)
  const picker = usePhotoPicker((ids) => setPhotoId(ids[0] ?? null), { multiple: false })
  const { busy, error, run } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    const data: MealLogData = { date, slot, text: text.trim(), who, place: place.trim(), photoId, rating }
    if (await run(() => (editing.item ? api.updateItem(editing.item.id, data) : api.addItem('meal_log', data)))) {
      if (!editing.item) celebrate([SLOTS.find((s) => s.id === slot)!.emoji, '😋', '✨'], null, 14)
      props.onSaved(date)
      onClose()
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
        <div className="meal-photo-row">
          {photo && <img className="meal-photo-preview" src={photo} alt="" />}
          <button type="button" className="button" onClick={picker.pick} disabled={picker.busy}>
            📷 {picker.status ?? (photoId ? t('Change photo') : t('Add a photo'))}
          </button>
          {photoId && (
            <button type="button" className="link-button" onClick={() => setPhotoId(null)}>
              {t('Remove')}
            </button>
          )}
          {picker.element}
        </div>
        {picker.error && <p className="error">{picker.error}</p>}
        <Field label={t('Day')} type="date" value={date} max={todayISO()} onChange={(e) => e.target.value && setDate(e.target.value)} />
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
