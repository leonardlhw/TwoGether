import { ShareInChat } from '../../components/ShareInChat'
import { useCallback, useState, type FormEvent } from 'react'
import { celebrate } from '../../lib/motion'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { daysBetween, formatDate, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import type { Item, ISODate, Space } from '../../lib/types'
import { MealsDiary } from '../meals/MealsDiary'
import { KitchenScreen } from '../kitchen/KitchenScreen'
import { Wheel } from './Wheel'
import { pickWeighted, placeWeight } from './wheelLogic'
import type { MealLogData } from '../meals/mealLogic'
import { emptyPlan, PlansCard, type PlanDraft } from './PlanToEat'

export interface PlaceData {
  name: string
  cuisine: string
  /** 1 = cheap, 2 = mid, 3 = treat */
  price: 1 | 2 | 3
  /** Would we eat here again? */
  again?: 'yes' | 'maybe' | 'no'
  /** What to order, what to skip, parking… */
  notes?: string
}

export interface MealData {
  placeId: string
  name: string
  date: ISODate
}

const PRICE = ['', '$', '$$', '$$$']
const AGAIN_EMOJI = { yes: '👍', maybe: '🤔', no: '👎' } as const
const AGAIN_LABEL = { yes: 'Would eat again', maybe: 'Maybe again', no: 'Not again' } as const

const VIEW_KEY = 'twogether.foodView'

/** Food: our meal diary (what we ate), plan to eat (where and what next, with the wheel), and our kitchen (cook at home). */
export function FoodScreen({ space }: { space: Space }) {
  const [view, setViewNow] = useState<'diary' | 'plan' | 'kitchen'>(() => {
    try {
      const saved = localStorage.getItem(VIEW_KEY)
      return saved === 'plan' || saved === 'wheel' ? 'plan' : saved === 'kitchen' ? 'kitchen' : 'diary'
    } catch {
      return 'diary'
    }
  })
  const [prefill, setPrefill] = useState<PlanDraft | null>(null)
  const setView = (v: 'diary' | 'plan' | 'kitchen') => {
    setViewNow(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {
      // not important
    }
  }
  return (
    <div className="stack">
      <Segmented
        label={t('Food')}
        value={view}
        onChange={setView}
        options={[
          { value: 'diary', label: `🍽️ ${t('Meal diary')}` },
          { value: 'plan', label: `🗓️ ${t('Plan to eat')}` },
          { value: 'kitchen', label: `🧑‍🍳 ${t('Kitchen')}` },
        ]}
      />
      {view === 'diary' ? (
        <MealsDiary space={space} />
      ) : view === 'kitchen' ? (
        <KitchenScreen space={space} />
      ) : (
        <>
          <PlansCard space={space} prefill={prefill} onPrefillUsed={() => setPrefill(null)} />
          <h2 className="section-title">🎡 {t('What to eat')}</h2>
          <FoodWheel onPlan={(name) => setPrefill({ ...emptyPlan(), where: name })} />
        </>
      )}
    </div>
  )
}

function FoodWheel({ onPlan }: { onPlan: (place: string) => void }) {
  const places = useItems<PlaceData>('place')
  const meals = useItems<MealData>('meal', 50)
  const logs = useItems<MealLogData>('meal_log')
  const list = places.data ?? []
  const history = meals.data ?? []

  return (
    <>
      <SpinCard places={list} meals={history} logs={logs.data ?? []} onEaten={meals.reload} onPlan={onPlan} />
      <PlacesCard places={list} meals={history} onChange={places.reload} />
      {history.length > 0 && (
        <section className="card">
          <h2>{t('What we ate')}</h2>
          <ul className="list">
            {history.slice(0, 10).map((m) => (
              <li key={m.id}>
                <p>{m.data.name}</p>
                <span className="muted small">{formatDate(m.data.date)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

/** Days since we last ate at a place, or null if never. */
function lastEaten(placeId: string, meals: Item<MealData>[], today: ISODate): number | null {
  const meal = meals.find((m) => m.data.placeId === placeId)
  return meal ? daysBetween(meal.data.date, today) : null
}

function SpinCard({ places, meals, logs, onEaten, onPlan }: { places: Item<PlaceData>[]; meals: Item<MealData>[]; logs: Item<MealLogData>[]; onEaten: () => void; onPlan: (place: string) => void }) {
  const today = todayISO()
  const [maxPrice, setMaxPrice] = useState<'1' | '2' | '3'>('3')
  const [fresh, setFresh] = useState(true)
  const [smart, setSmart] = useState(true)
  const [winner, setWinner] = useState<Item<PlaceData> | null>(null)
  const [spinning, setSpinning] = useState(false)
  const [pick, setPick] = useState<{ index: number; turn: number } | null>(null)
  const { busy, error, run } = useSubmit()

  const candidates = places.filter((p) => {
    if (p.data.price > Number(maxPrice)) return false
    if (smart && p.data.again === 'no') return false
    const days = lastEaten(p.id, meals, today)
    return !fresh || days === null || days >= 7
  })

  function spin() {
    if (candidates.length < 2 || spinning) return
    setWinner(null)
    setSpinning(true)
    // Smart: places we loved (and would eat again) come up more often, ones we just had less.
    const weights = candidates.map((p) => (smart ? placeWeight(p, logs, lastEaten(p.id, meals, today)) : 1))
    setPick((prev) => ({ index: pickWeighted(weights), turn: (prev?.turn ?? 0) + 1 }))
  }

  async function eatHere() {
    if (!winner) return
    if (await run(() => api.addItem<MealData>('meal', { placeId: winner.id, name: winner.data.name, date: today }))) {
      setWinner(null)
      onEaten()
    }
  }

  const tonight = meals.find((m) => m.data.date === today)

  return (
    <section className="card spin-card">
      {tonight && <p className="tonight">{t('Tonight: {name}', { name: tonight.data.name })}</p>}
      {places.length < 2 ? (
        <p className="muted">{t('Add at least two places below, then spin to decide what to eat.')}</p>
      ) : (
        <>
          <Wheel
            labels={candidates.map((c) => c.data.name)}
            pick={pick}
            onDone={() => {
              setSpinning(false)
              if (pick) {
                setWinner(candidates[pick.index] ?? null)
                celebrate(['🍽️', '😋', '✨', '🎉'], null, 24)
              }
            }}
          />
          {winner ? (
            <div className="winner">
              <p className="eyebrow">{t('The wheel says')}</p>
              <p className="winner-name">{winner.data.name}</p>
              {winner.data.notes && <p className="muted small place-notes">📝 {winner.data.notes}</p>}
              <div className="row center">
                <button className="button primary" onClick={eatHere} disabled={busy}>
                  {t("Let's eat here")}
                </button>
                <button className="button" onClick={() => onPlan(winner.data.name)}>
                  📌 {t('Plan it')}
                </button>
                <button className="button" onClick={spin}>
                  {t('Spin again')}
                </button>
              </div>
            </div>
          ) : (
            <button className="button primary spin-button" onClick={spin} disabled={spinning || candidates.length < 2}>
              {spinning ? t('Spinning…') : t('Spin')}
            </button>
          )}
          <div className="filters">
            <Segmented
              label={t('Price')}
              value={maxPrice}
              onChange={(v) => {
                setMaxPrice(v)
                setPick(null)
                setWinner(null)
              }}
              options={[
                { value: '1', label: '$' },
                { value: '2', label: t('Up to $$') },
                { value: '3', label: t('Any price') },
              ]}
            />
            <label className="check">
              <input
                type="checkbox"
                checked={fresh}
                onChange={(e) => {
                  setFresh(e.target.checked)
                  setPick(null)
                  setWinner(null)
                }}
              />
              {t('Skip places we ate at this week')}
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={smart}
                onChange={(e) => {
                  setSmart(e.target.checked)
                  setPick(null)
                  setWinner(null)
                }}
              />
              {t('Smart spin: favourites more often')}
            </label>
            {candidates.length < 2 && <p className="muted small">{t('Fewer than two places match. Loosen the filters.')}</p>}
          </div>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  )
}

function PlacesCard({ places, meals, onChange }: { places: Item<PlaceData>[]; meals: Item<MealData>[]; onChange: () => void }) {
  const today = todayISO()
  const [editing, setEditing] = useState<Item<PlaceData> | 'new' | null>(null)
  const close = useCallback(() => setEditing(null), [])

  return (
    <section className="card">
      <div className="card-head">
        <h2>{t('Our places and dishes')}</h2>
        <button className="button small primary" onClick={() => setEditing('new')}>
          {t('+ Add')}
        </button>
      </div>
      {places.length === 0 ? (
        <p className="muted small">{t('No places yet.')}</p>
      ) : (
        <ul className="list">
          {places.map((p) => {
            const days = lastEaten(p.id, meals, today)
            return (
              <li key={p.id}>
                <button className="row-button" onClick={() => setEditing(p)} aria-label={t('Edit {name}', { name: p.data.name })}>
                  <div>
                    <p>
                      {p.data.name} <span className="muted small">{PRICE[p.data.price]}</span>
                      {p.data.again && <span className="place-again" title={t(AGAIN_LABEL[p.data.again])}>{AGAIN_EMOJI[p.data.again]}</span>}
                    </p>
                    {p.data.notes && <p className="small place-notes">📝 {p.data.notes}</p>}
                    <p className="muted small">
                      {[p.data.cuisine, days === null ? t('not tried yet') : days === 0 ? t('eaten today') : days === 1 ? t('eaten yesterday') : t('eaten {n} days ago', { n: days })]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <span className="chevron" aria-hidden>
                    ✏️
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {editing && (
        <Sheet title={editing === 'new' ? t('Add a place') : t('Edit {name}', { name: editing.data.name })} onClose={close}>
          <PlaceForm
            place={editing === 'new' ? undefined : editing}
            onDone={() => {
              setEditing(null)
              onChange()
            }}
          />
        </Sheet>
      )}
    </section>
  )
}

function PlaceForm({ place, onDone }: { place?: Item<PlaceData>; onDone: () => void }) {
  const [name, setName] = useState(place?.data.name ?? '')
  const [cuisine, setCuisine] = useState(place?.data.cuisine ?? '')
  const [price, setPrice] = useState<'1' | '2' | '3'>(String(place?.data.price ?? 2) as '1' | '2' | '3')
  const [again, setAgain] = useState<'yes' | 'maybe' | 'no' | ''>(place?.data.again ?? '')
  const [notes, setNotes] = useState(place?.data.notes ?? '')
  const { busy, error, run } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    const data: PlaceData = {
      name: name.trim(),
      cuisine: cuisine.trim(),
      price: Number(price) as 1 | 2 | 3,
      ...(again ? { again } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    }
    if (await run(() => (place ? api.updateItem(place.id, data) : api.addItem('place', data)))) onDone()
  }

  async function remove() {
    if (place && window.confirm(t('Remove {name} from our list?', { name: place.data.name }))) {
      if (await run(() => api.removeItem(place.id))) onDone()
    }
  }

  return (
    <form className="form" onSubmit={save}>
      <Field label={t('Name')} value={name} onChange={(e) => setName(e.target.value)} required maxLength={50} placeholder={t('Nasi lemak at the corner')} autoFocus={!place} />
      <Field label={t('Type of food (optional)')} value={cuisine} onChange={(e) => setCuisine(e.target.value)} maxLength={30} placeholder={t('Malay, Japanese, home cooking…')} />
      <Segmented
        label={t('Price')}
        value={price}
        onChange={setPrice}
        options={[
          { value: '1', label: t('$ cheap') },
          { value: '2', label: t('$$ mid') },
          { value: '3', label: t('$$$ treat') },
        ]}
      />
      <div className="field">
        <span className="field-label">{t('Eat here again?')}</span>
        <div className="chips">
          {(['yes', 'maybe', 'no'] as const).map((a) => (
            <button type="button" key={a} className={again === a ? 'chip selected' : 'chip'} aria-pressed={again === a} onClick={() => setAgain(again === a ? '' : a)}>
              {AGAIN_EMOJI[a]} {t(AGAIN_LABEL[a])}
            </button>
          ))}
        </div>
      </div>
      <Field label={t('Notes (optional)')} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={140} placeholder={t('Get the laksa, skip the drinks')} />
      {error && <p className="error">{error}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? t('Saving…') : place ? t('Save') : t('Add to our list')}
      </button>
      {place && <ShareInChat share={{ kind: 'place', id: place.id, emoji: '📍', title: place.data.name, sub: [place.data.cuisine, place.data.notes].filter(Boolean).join(' · ') || undefined, tab: 'food' }} />}
      {place && (
        <button type="button" className="button danger" onClick={remove} disabled={busy}>
          {t('Delete')}
        </button>
      )}
    </form>
  )
}
