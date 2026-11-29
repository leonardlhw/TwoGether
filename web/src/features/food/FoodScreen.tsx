import { useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { daysBetween, formatDate, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import type { Item, ISODate } from '../../lib/types'
import { Wheel } from './Wheel'

export interface PlaceData {
  name: string
  cuisine: string
  /** 1 = cheap, 2 = mid, 3 = treat */
  price: 1 | 2 | 3
}

export interface MealData {
  placeId: string
  name: string
  date: ISODate
}

const PRICE = ['', '$', '$$', '$$$']

export function FoodScreen() {
  const places = useItems<PlaceData>('place')
  const meals = useItems<MealData>('meal', 50)
  const list = places.data ?? []
  const history = meals.data ?? []

  return (
    <>
      <SpinCard places={list} meals={history} onEaten={meals.reload} />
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

function SpinCard({ places, meals, onEaten }: { places: Item<PlaceData>[]; meals: Item<MealData>[]; onEaten: () => void }) {
  const today = todayISO()
  const [maxPrice, setMaxPrice] = useState<'1' | '2' | '3'>('3')
  const [fresh, setFresh] = useState(true)
  const [winner, setWinner] = useState<Item<PlaceData> | null>(null)
  const [spinning, setSpinning] = useState(false)
  const [pick, setPick] = useState<{ index: number; turn: number } | null>(null)
  const { busy, error, run } = useSubmit()

  const candidates = places.filter((p) => {
    if (p.data.price > Number(maxPrice)) return false
    const days = lastEaten(p.id, meals, today)
    return !fresh || days === null || days >= 7
  })

  function spin() {
    if (candidates.length < 2 || spinning) return
    setWinner(null)
    setSpinning(true)
    setPick((prev) => ({ index: Math.floor(Math.random() * candidates.length), turn: (prev?.turn ?? 0) + 1 }))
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
              if (pick) setWinner(candidates[pick.index] ?? null)
            }}
          />
          {winner ? (
            <div className="winner">
              <p className="eyebrow">{t('The wheel says')}</p>
              <p className="winner-name">{winner.data.name}</p>
              <div className="row center">
                <button className="button primary" onClick={eatHere} disabled={busy}>
                  {t("Let's eat here")}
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
  const [name, setName] = useState('')
  const [cuisine, setCuisine] = useState('')
  const [price, setPrice] = useState<'1' | '2' | '3'>('2')
  const { busy, error, run } = useSubmit()

  async function add(e: FormEvent) {
    e.preventDefault()
    const data: PlaceData = { name: name.trim(), cuisine: cuisine.trim(), price: Number(price) as 1 | 2 | 3 }
    if (await run(() => api.addItem('place', data))) {
      setName('')
      setCuisine('')
      onChange()
    }
  }

  async function remove(p: Item<PlaceData>) {
    if (window.confirm(t('Remove {name} from our list?', { name: p.data.name }))) {
      if (await run(() => api.removeItem(p.id))) onChange()
    }
  }

  return (
    <section className="card">
      <h2>{t('Our places and dishes')}</h2>
      <form className="form inline-form" onSubmit={add}>
        <Field label={t('Name')} value={name} onChange={(e) => setName(e.target.value)} required maxLength={50} placeholder={t('Nasi lemak at the corner')} />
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
        <button className="button primary small" disabled={busy}>
          {t('Add to our list')}
        </button>
      </form>
      {places.length === 0 ? (
        <p className="muted small">{t('No places yet.')}</p>
      ) : (
        <ul className="list">
          {places.map((p) => {
            const days = lastEaten(p.id, meals, today)
            return (
              <li key={p.id}>
                <div>
                  <p>
                    {p.data.name} <span className="muted small">{PRICE[p.data.price]}</span>
                  </p>
                  <p className="muted small">
                    {[p.data.cuisine, days === null ? t('not tried yet') : days === 0 ? t('eaten today') : t('eaten {n} days ago', { n: days })]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <button className="icon-button" onClick={() => remove(p)} aria-label={t('Delete')}>
                  ×
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  )
}
