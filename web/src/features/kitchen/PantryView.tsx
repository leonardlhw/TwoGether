import { useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { addDays, todayISO } from '../../lib/dates'
import { getLang, t } from '../../lib/i18n'
import { showToast } from '../../lib/toast'
import type { Item } from '../../lib/types'
import { CATS, ING, ingName, matchIngredient, PLACES } from './ingredients'
import { addToShopping, placeLabel, useUp } from './kitchenActions'
import { daysLeft, defaultExpiry, type PantryData } from './kitchenLogic'
import type { Kitchen } from './kitchenUi'

/** Things most kitchens keep: one tap to add (only the ones we don't have yet are shown). */
const COMMON = [
  'egg',
  'rice',
  'onion',
  'garlic',
  'shallot',
  'ginger',
  'chicken',
  'tofu',
  'tomato',
  'potato',
  'carrot',
  'cabbage',
  'choy_sum',
  'spring_onion',
  'chili',
  'soy_sauce',
  'oyster_sauce',
  'dark_soy',
  'kicap_manis',
  'chili_paste',
  'sesame_oil',
  'cornstarch',
  'instant_noodle',
  'bread',
  'milk',
  'butter',
  'anchovies',
  'dried_shrimp',
  'curry_powder',
  'santan',
  'fish_ball',
  'bean_sprout',
  'prawn',
  'minced_meat',
  'yellow_mee',
  'bee_hoon',
]

/** What's in our kitchen, where it is, and what runs out soon. Adding is one line: type and enter. */
export function PantryView({ k }: { k: Kitchen }) {
  const today = todayISO()
  const [text, setText] = useState('')
  const [group, setGroup] = useState<'place' | 'type'>('place')
  const [editing, setEditing] = useState<Item<PantryData> | 'new' | null>(null)
  const [checking, setChecking] = useState(false)
  const { busy, error, run } = useSubmit()
  const items = k.pantry.filter((p) => !p.data.out)
  const out = k.pantry.filter((p) => p.data.out)
  const haveIds = new Set(k.pantry.map((p) => p.data.ing).filter(Boolean))
  const common = COMMON.filter((id) => !haveIds.has(id)).slice(0, 12)
  const typedMatch = text.trim() ? matchIngredient(text) : null

  async function add(name: string, ing: string | null) {
    const known = ing ? ING.get(ing) : undefined
    const place = known?.place ?? 'fridge'
    const data: PantryData = {
      name: name.trim().slice(0, 60),
      ing,
      place,
      qty: '',
      expires: defaultExpiry(ing, place, today),
    }
    // Already here: don't add twice.
    if (k.pantry.some((p) => !p.data.out && ((ing && p.data.ing === ing) || p.data.name.toLowerCase() === data.name.toLowerCase()))) {
      showToast(t('{name} is already in the kitchen', { name: data.name }))
      return true
    }
    const ok = await run(() => api.addItem<PantryData>('pantry', data))
    if (ok) {
      showToast(t('{name} → {place}', { name: data.name, place: placeLabel(place) }))
      k.reload()
    }
    return ok
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    // Several at once: "eggs, tofu, taugeh"
    const names = text
      .split(/[,，、\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (!names.length) return
    for (const n of names) await add(n, matchIngredient(n))
    setText('')
  }

  const groups =
    group === 'place'
      ? [
          ...PLACES.map((p) => ({
            key: p.id,
            title: `${p.emoji} ${t(p.label)}`,
          })),
          ...[...new Set(items.map((i) => i.data.place).filter((pl) => !PLACES.some((p) => p.id === pl)))].map((pl) => ({ key: pl, title: `📦 ${pl}` })),
        ].map((g) => ({
          ...g,
          items: items.filter((i) => i.data.place === g.key),
        }))
      : [
          ...CATS.map((c) => ({
            key: c.id,
            title: `${c.emoji} ${t(c.label)}`,
          })),
          { key: 'other', title: `📦 ${t('Other')}` },
        ].map((g) => ({
          ...g,
          items: items.filter((i) => (i.data.ing ? ING.get(i.data.ing)?.cat : 'other') === g.key),
        }))
  // Soonest to expire first, then by name.
  const sorted = (list: Item<PantryData>[]) => [...list].sort((a, b) => (a.data.expires || '9999').localeCompare(b.data.expires || '9999') || a.data.name.localeCompare(b.data.name))

  return (
    <>
      <section className="card pantry-add">
        <form className="pantry-add-row" onSubmit={submit}>
          <input
            className="input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('Add: eggs, taugeh, 鸡肉…')}
            aria-label={t('Add an ingredient')}
            enterKeyHint="done"
            maxLength={200}
          />
          <button className="button primary" disabled={busy || !text.trim()} aria-label={t('Add')}>
            ＋
          </button>
        </form>
        {typedMatch && !text.includes(',') && (
          <p className="muted small pantry-hint">
            {t('Goes to {place}', {
              place: placeLabel(ING.get(typedMatch)!.place),
            })}{' '}
            · {ingName(typedMatch, getLang())}
          </p>
        )}
        {common.length > 0 && (
          <div className="chips scroll-chips pantry-common" aria-label={t('Quick add')}>
            {common.map((id) => (
              <button key={id} type="button" className="chip" onClick={() => void add(ingName(id, getLang()), id)} disabled={busy}>
                ＋ {ingName(id, getLang())}
              </button>
            ))}
          </div>
        )}
        {error && <p className="error">{error}</p>}
      </section>

      {items.length > 0 && (
        <div className="pantry-toolbar">
          <button type="button" className="link-button stock-link" onClick={() => setChecking(true)}>
            ✅ {t('Check')} · {t('{n} things', { n: items.length })}
          </button>
          <Segmented
            label={t('Group by')}
            value={group}
            onChange={setGroup}
            options={[
              { value: 'place', label: t('By place') },
              { value: 'type', label: t('By type') },
            ]}
          />
        </div>
      )}

      {items.length >= 5 && stockDue(today) && (
        <button type="button" className="card kitchen-nudge stock-nudge" onClick={() => setChecking(true)}>
          <span aria-hidden>🧹</span>
          <span>
            <strong>{t('Quick check: what’s still here?')}</strong>
            <span className="muted small">{t('A minute a week keeps the ideas right.')}</span>
          </span>
          <span className="chevron" aria-hidden>
            ›
          </span>
        </button>
      )}

      {items.length === 0 && (
        <section className="card empty-state">
          <p className="empty-emoji">🧊</p>
          <p>{t('Nothing here yet. Tap the things you have above, or type them in.')}</p>
        </section>
      )}

      {groups
        .filter((g) => g.items.length)
        .map((g) => (
          <section key={g.key} className="card pantry-group">
            <div className="card-head">
              <h2>{g.title}</h2>
              <span className="muted small">{g.items.length}</span>
            </div>
            <ul className="pantry-list">
              {sorted(g.items).map((p) => (
                <li key={p.id}>
                  <button type="button" className="pantry-row" onClick={() => setEditing(p)}>
                    <span className="pantry-name">
                      {p.data.leftover ? '🥡 ' : ''}
                      {p.data.ing ? ingName(p.data.ing, getLang()) : p.data.name}
                      {p.data.staple && (
                        <span className="pantry-star" aria-label={t('Staple')}>
                          {' '}
                          ⭐
                        </span>
                      )}
                    </span>
                    {p.data.qty && <span className="muted small">{p.data.qty}</span>}
                    <Expiry expires={p.data.expires} today={today} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}

      {out.length > 0 && (
        <section className="card pantry-out">
          <div className="card-head">
            <h2>🛒 {t('Ran out')}</h2>
            <span className="muted small">{t('On the shopping list')}</span>
          </div>
          <div className="chips">
            {out.map((p) => (
              <button key={p.id} type="button" className="chip" onClick={() => setEditing(p)}>
                {p.data.ing ? ingName(p.data.ing, getLang()) : p.data.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {checking && <StockTakeSheet k={k} onClose={() => setChecking(false)} />}
      {editing && <PantrySheet k={k} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function Expiry({ expires, today }: { expires?: string; today: string }) {
  const d = daysLeft(expires, today)
  if (d === null) return null
  const text = d < 0 ? t('Expired') : d === 0 ? t('Today') : d === 1 ? t('Tomorrow') : d <= 14 ? t('{n} days', { n: d }) : t('{n} wk', { n: Math.round(d / 7) })
  return <span className={d <= 0 ? 'expiry bad' : d <= 2 ? 'expiry soon' : 'expiry'}>{text}</span>
}

const EXPIRY_QUICK: { label: string; days: number | null }[] = [
  { label: '3 days', days: 3 },
  { label: '1 week', days: 7 },
  { label: '2 weeks', days: 14 },
  { label: '1 month', days: 30 },
  { label: 'No date', days: null },
]

/** One ingredient: name, how much, where, until when, staple; used up or removed. */
function PantrySheet({ k, item, onClose }: { k: Kitchen; item: Item<PantryData> | null; onClose: () => void }) {
  const today = todayISO()
  const d = item?.data
  const [name, setName] = useState(d ? (d.ing ? ingName(d.ing, getLang()) : d.name) : '')
  const [qty, setQty] = useState(d?.qty ?? '')
  const [place, setPlace] = useState<string>(d?.place ?? 'fridge')
  const [expires, setExpires] = useState(d?.expires ?? '')
  const [staple, setStaple] = useState(!!d?.staple)
  const [newPlace, setNewPlace] = useState<string | null>(null)
  const { busy, error, run } = useSubmit()
  const custom = [...new Set(k.pantry.map((p) => p.data.place).filter((pl) => !PLACES.some((p) => p.id === pl)))]

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const ing = matchIngredient(name)
    const data: PantryData = {
      name: name.trim().slice(0, 60),
      ing,
      place,
      qty: qty.trim().slice(0, 30),
      expires,
      staple,
      out: item?.data.out && !staple ? false : item?.data.out,
    }
    if (await run(() => (item ? api.updateItem<PantryData>(item.id, data) : api.addItem<PantryData>('pantry', data)))) {
      k.reload()
      onClose()
    }
  }

  async function usedUp() {
    if (!item) return
    if (await run(() => useUp([item], k.shopping))) {
      showToast(item.data.staple ? t('{name} ran out → shopping list', { name }) : t('{name} used up', { name }))
      k.reload()
      onClose()
    }
  }

  async function remove() {
    if (item && (await run(() => api.removeItem(item.id)))) {
      k.reload()
      onClose()
    }
  }

  async function buyAgain() {
    if (!item) return
    if (await run(() => addToShopping([{ name: item.data.name, id: item.data.ing }], k.shopping))) {
      showToast(t('🛒 On the shopping list'))
      k.reload()
    }
  }

  return (
    <Sheet title={item ? name || t('Ingredient') : t('Add an ingredient')} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <div className="two-col">
          <Field label={t('What')} value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
          <Field label={t('How much (optional)')} value={qty} onChange={(e) => setQty(e.target.value)} maxLength={30} placeholder={t('500g, 6, half…')} />
        </div>
        <div className="field">
          <span className="field-label">{t('Where')}</span>
          <div className="chips">
            {PLACES.map((p) => (
              <button key={p.id} type="button" className={place === p.id ? 'chip selected' : 'chip'} onClick={() => setPlace(p.id)}>
                {p.emoji} {t(p.label)}
              </button>
            ))}
            {custom.map((pl) => (
              <button key={pl} type="button" className={place === pl ? 'chip selected' : 'chip'} onClick={() => setPlace(pl)}>
                📦 {pl}
              </button>
            ))}
            {newPlace === null ? (
              <button type="button" className="chip" onClick={() => setNewPlace('')}>
                ＋ {t('Other place')}
              </button>
            ) : (
              <input
                className="input chip-input"
                autoFocus
                value={newPlace}
                placeholder={t('e.g. Drawer')}
                maxLength={20}
                onChange={(e) => setNewPlace(e.target.value)}
                onBlur={() => {
                  if (newPlace.trim()) setPlace(newPlace.trim())
                  setNewPlace(null)
                }}
              />
            )}
          </div>
        </div>
        <div className="field">
          <span className="field-label">{t('Best before')}</span>
          <div className="chips">
            {EXPIRY_QUICK.map((q) => {
              const value = q.days === null ? '' : addDays(today, q.days)
              return (
                <button key={q.label} type="button" className={expires === value ? 'chip selected' : 'chip'} onClick={() => setExpires(value)}>
                  {t(q.label)}
                </button>
              )
            })}
          </div>
          <input className="input" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} aria-label={t('Pick a date')} />
        </div>
        <label className="check">
          <input type="checkbox" checked={staple} onChange={(e) => setStaple(e.target.checked)} />⭐ {t('Always keep some (when it runs out, it goes on the shopping list)')}
        </label>
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {item && (
          <div className="sheet-actions-row">
            {item.data.out ? (
              <button type="button" className="button" onClick={() => void buyAgain()} disabled={busy}>
                🛒 {t('Buy again')}
              </button>
            ) : (
              <button type="button" className="button" onClick={() => void usedUp()} disabled={busy}>
                🍽️ {t('Used up')}
              </button>
            )}
            <button type="button" className="button danger" onClick={() => void remove()} disabled={busy}>
              {t('Delete')}
            </button>
          </div>
        )}
      </form>
    </Sheet>
  )
}

const STOCK_KEY = 'twogether.stockTake'
/** Time for the weekly check (never done, or over 7 days ago). */
function stockDue(today: string) {
  const last = localStorage.getItem(STOCK_KEY)
  return !last || daysLeft(last, today)! < -7
}

type Stock = 'have' | 'low' | 'gone'

/**
 * The weekly stock-take: go through everything and tap what's running low (→ shopping list) or
 * finished (→ off the list; staples go on the shopping list). Everything else stays.
 */
function StockTakeSheet({ k, onClose }: { k: Kitchen; onClose: () => void }) {
  const today = todayISO()
  const lang = getLang()
  const [marks, setMarks] = useState<Record<string, Stock>>({})
  const { busy, error, run } = useSubmit()
  const items = k.pantry.filter((p) => !p.data.out)
  const places = [
    ...PLACES.map((p) => ({ key: p.id as string, title: `${p.emoji} ${t(p.label)}` })),
    ...[...new Set(items.map((i) => i.data.place).filter((pl) => !PLACES.some((p) => p.id === pl)))].map((pl) => ({ key: pl, title: `📦 ${pl}` })),
  ]
  const low = items.filter((p) => marks[p.id] === 'low')
  const gone = items.filter((p) => marks[p.id] === 'gone')
  const name = (p: Item<PantryData>) => (p.data.leftover ? '🥡 ' : '') + (p.data.ing ? ingName(p.data.ing, lang) : p.data.name)

  async function save() {
    const ok = await run(async () => {
      if (low.length)
        await addToShopping(
          low.map((p) => ({ name: p.data.name, id: p.data.ing })),
          k.shopping,
        )
      if (gone.length) await useUp(gone, k.shopping)
    })
    if (ok) {
      localStorage.setItem(STOCK_KEY, today)
      showToast(low.length || gone.length ? t('✅ Kitchen updated · {n} on the shopping list', { n: low.length + gone.filter((p) => p.data.staple).length }) : t('✅ All still here'))
      k.reload()
      onClose()
    }
  }

  return (
    <Sheet title={`🧹 ${t('What’s still here?')}`} onClose={onClose}>
      <div className="form">
        <p className="field-hint">{t('Tap “Running low” to put it on the shopping list, or “Gone” if it’s finished. Leave the rest.')}</p>
        {places.map((pl) => {
          const list = items.filter((i) => i.data.place === pl.key)
          if (!list.length) return null
          return (
            <section key={pl.key} className="stock-group">
              <h3>{pl.title}</h3>
              <ul className="stock-list">
                {list.map((p) => {
                  const m = marks[p.id] ?? 'have'
                  return (
                    <li key={p.id} className={`stock-row ${m}`}>
                      <span className="stock-name">{name(p)}</span>
                      <span className="stock-choices" role="radiogroup" aria-label={name(p)}>
                        {(['have', 'low', 'gone'] as Stock[]).map((c) => (
                          <button
                            key={c}
                            type="button"
                            role="radio"
                            aria-checked={m === c}
                            className={m === c ? `stock-choice ${c} on` : `stock-choice ${c}`}
                            onClick={() => setMarks((old) => ({ ...old, [p.id]: c }))}
                          >
                            {c === 'have' ? t('Still have') : c === 'low' ? t('Running low') : t('Gone')}
                          </button>
                        ))}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
        {error && <p className="error">{error}</p>}
        <button type="button" className="button primary" onClick={() => void save()} disabled={busy}>
          {busy ? t('Saving…') : low.length || gone.length ? t('Update ({n})', { n: low.length + gone.length }) : t('All still here')}
        </button>
      </div>
    </Sheet>
  )
}
