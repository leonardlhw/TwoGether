import { useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { addDays, todayISO } from '../../lib/dates'
import { appLocale, getLang, t } from '../../lib/i18n'
import { showToast } from '../../lib/toast'
import type { Item } from '../../lib/types'
import { RATINGS } from '../meals/mealLogic'
import { DishSheet, PlanSheet } from './DishSheet'
import { DISHES, type MenuSlot } from './dishes'
import { ING, ingName, matchIngredient } from './ingredients'
import { addToShopping, showIng } from './kitchenActions'
import { dishIngs, groupSuggestions, hasIng, suggest, toBuyFor, toDefrost, weekOf, type DishIng, type MenuData } from './kitchenLogic'
import { dishName, MENU_SLOTS, nameOf, type Kitchen, type Target } from './kitchenUi'

/** Our menu: a week at a glance, each day's breakfast, lunch and dinner, and dishes we asked for. */
export function MenuView({ k }: { k: Kitchen }) {
  const today = todayISO()
  const [day, setDay] = useState(today)
  const [open, setOpen] = useState<Target | null>(null)
  const [adding, setAdding] = useState<{ slot: MenuSlot; day: string } | null>(null)
  const [planning, setPlanning] = useState<Item<MenuData> | null>(null)
  const { busy, run } = useSubmit()
  const week = weekOf(day)
  const onDay = (d: string) => k.menu.filter((m) => m.data.day === d && !m.data.request)
  const requests = k.menu.filter((m) => m.data.request && !m.data.done)
  const weekMenu = k.menu.filter((m) => week.includes(m.data.day) && m.data.day >= today)
  const toBuy = toBuyFor(
    weekMenu,
    k.have,
    k.shopping.filter((s) => !s.data.done).map((s) => s.data.text),
  )
  const shownSlots = MENU_SLOTS.filter((s) => s.id !== 'snack' || onDay(day).some((m) => m.data.slot === 'snack'))
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00`).toLocaleDateString(appLocale(), o)

  async function buyAll() {
    let added = 0
    if (await run(async () => void (added = await addToShopping(toBuy, k.shopping)))) {
      showToast(t('🛒 {n} added to the shopping list', { n: added }))
      k.reload()
    }
  }

  return (
    <>
      <section className="card menu-week">
        <div className="menu-week-head">
          <button type="button" className="icon-button" onClick={() => setDay(addDays(day, -7))} aria-label={t('Last week')}>
            ‹
          </button>
          <p className="menu-week-title">
            {week[0] === weekOf(today)[0] ? t('This week') : `${fmt(week[0], { day: 'numeric', month: 'short' })} – ${fmt(week[6], { day: 'numeric', month: 'short' })}`}
          </p>
          <button type="button" className="icon-button" onClick={() => setDay(addDays(day, 7))} aria-label={t('Next week')}>
            ›
          </button>
        </div>
        <div className="menu-days" role="tablist">
          {week.map((d) => {
            const count = onDay(d).length
            return (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={d === day}
                className={['menu-day', d === day && 'selected', d === today && 'today', d < today && 'past'].filter(Boolean).join(' ')}
                onClick={() => setDay(d)}
              >
                <span className="menu-day-name">{fmt(d, { weekday: 'narrow' })}</span>
                <span className="menu-day-num">{Number(d.slice(8))}</span>
                <span className="menu-day-dots" aria-label={t('{n} dishes', { n: count })}>
                  {Array.from({ length: Math.min(count, 3) }, (_, i) => (
                    <i key={i} />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {toBuy.length > 0 && (
        <button type="button" className="card menu-buy" onClick={() => void buyAll()} disabled={busy}>
          <span aria-hidden>🛒</span>
          <span>
            <strong>{t('Buy {n} things for this week', { n: toBuy.length })}</strong>
            <span className="muted small">
              {toBuy.slice(0, 5).map(showIng).join(t(', '))}
              {toBuy.length > 5 ? '…' : ''}
            </span>
          </span>
          <span className="menu-buy-add">{t('Add all')}</span>
        </button>
      )}

      {requests.length > 0 && (
        <section className="card menu-requests">
          <h2>🥺 {t('Asked for')}</h2>
          <ul className="list">
            {requests.map((r) => (
              <li key={r.id}>
                <button type="button" className="row-button" onClick={() => setOpen({ kind: 'menu', item: r })}>
                  <div>
                    <p>{r.data.dish}</p>
                    <span className="muted small">
                      {t('{name} wants this', {
                        name: nameOf(k, r.data.requestedBy),
                      })}
                    </span>
                  </div>
                </button>
                <button type="button" className="button small primary" onClick={() => setPlanning(r)}>
                  📅 {t('Plan it')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <h2 className="section-title menu-day-title">{day === today ? t('Today') : day === addDays(today, 1) ? t('Tomorrow') : fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>

      {shownSlots.map((s) => {
        const dishes = onDay(day).filter((m) => m.data.slot === s.id)
        return (
          <section key={s.id} className="card menu-slot">
            <div className="card-head">
              <h3>
                {s.emoji} {t(s.label)}
              </h3>
              <button type="button" className="link-button" onClick={() => setAdding({ slot: s.id, day })} aria-label={t('Add to {meal}', { meal: t(s.label) })}>
                ＋ {t('Add')}
              </button>
            </div>
            {dishes.length ? (
              <ul className="menu-dishes">
                {dishes.map((m) => {
                  const need = m.data.ings.filter((i) => !hasIng(i, k.have)).length
                  return (
                    <li key={m.id}>
                      <button type="button" className={m.data.done ? 'menu-dish done' : 'menu-dish'} onClick={() => setOpen({ kind: 'menu', item: m })}>
                        <span className="menu-dish-name">{m.data.dish}</span>
                        <span className="menu-dish-sub">
                          {m.data.done ? (
                            <span className="idea-ok">
                              ✅ {t('Cooked')} {m.data.rating ? RATINGS[m.data.rating] : ''}
                            </span>
                          ) : need ? (
                            <span className="idea-need">🛒 {t('Need {n}', { n: need })}</span>
                          ) : (
                            <span className="idea-ok">{t('All at home')}</span>
                          )}
                          {m.data.cook && k.partner && <span className="muted"> · 🧑‍🍳 {nameOf(k, m.data.cook)}</span>}
                        </span>
                        {!m.data.done && m.data.day >= today && m.data.day <= addDays(today, 1) && toDefrost(m.data.ings, k.pantry).length > 0 && (
                          <span className="menu-defrost">
                            ❄️{' '}
                            {t('Defrost {name}', {
                              name: toDefrost(m.data.ings, k.pantry)
                                .map((p) => showIng({ name: p.data.name, id: p.data.ing }))
                                .join(t(', ')),
                            })}
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <button type="button" className="menu-empty" onClick={() => setAdding({ slot: s.id, day })}>
                {t('Nothing planned · tap to add')}
              </button>
            )}
          </section>
        )
      })}
      {!shownSlots.some((s) => s.id === 'snack') && (
        <button type="button" className="link-button menu-snack" onClick={() => setAdding({ slot: 'snack', day })}>
          ＋ {t('Add a snack or dessert')}
        </button>
      )}

      {open && <DishSheet k={k} target={open} onClose={() => setOpen(null)} />}
      {planning && <PlanSheet k={k} target={{ kind: 'menu', item: planning }} day={day} onClose={() => setPlanning(null)} onSaved={() => setPlanning(null)} />}
      {adding && <AddDishSheet k={k} slot={adding.slot} day={adding.day} onClose={() => setAdding(null)} />}
    </>
  )
}

/**
 * Plan a dish for a meal: pick from ideas (what we can cook now first), our recipes, or type any
 * dish and its ingredients.
 */
function AddDishSheet({ k, slot, day, onClose }: { k: Kitchen; slot: MenuSlot; day: string; onClose: () => void }) {
  const [name, setName] = useState('')
  const [ings, setIngs] = useState<DishIng[]>([])
  const [ingText, setIngText] = useState('')
  const [cook, setCook] = useState(k.me)
  const [pickedFrom, setPickedFrom] = useState<{
    dishId?: string
    recipeId?: string
  }>({})
  const { busy, error, run, setError } = useSubmit()
  const lang = getLang()
  const ideas = groupSuggestions(suggest({ have: k.have, slot }))
  const quick = [...ideas.ready, ...ideas.shop].slice(0, 6)
  const q = name.trim().toLowerCase()
  const matches = q
    ? [
        ...k.recipes
          .filter((r) => r.data.name.toLowerCase().includes(q))
          .map((r) => ({
            key: `r${r.id}`,
            label: `📖 ${r.data.name}`,
            pick: () => pickRecipe(r.id),
          })),
        ...DISHES.filter((d) => d.en.toLowerCase().includes(q) || d.zh.includes(q)).map((d) => ({
          key: d.id,
          label: dishName(d),
          pick: () => pickDish(d.id),
        })),
      ].slice(0, 6)
    : []
  const slotLabel = MENU_SLOTS.find((s) => s.id === slot)

  function pickDish(id: string) {
    const d = DISHES.find((x) => x.id === id)!
    setName(lang === 'zh' ? d.zh : d.en)
    setIngs(dishIngs(d))
    setPickedFrom({ dishId: d.id })
  }
  function pickRecipe(id: string) {
    const r = k.recipes.find((x) => x.id === id)!
    setName(r.data.name)
    setIngs(r.data.ings)
    setPickedFrom({
      recipeId: r.id,
      ...(r.data.dishId ? { dishId: r.data.dishId } : {}),
    })
  }
  function addIng() {
    const parts = ingText
      .split(/[,，、\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (!parts.length) return
    setIngs((list) => [...list, ...parts.map((p) => ({ name: p, id: matchIngredient(p) }))])
    setIngText('')
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError(t('What are you cooking?'))
    const pending = ingText.trim()
      ? ingText
          .split(/[,，、\n]/)
          .map((p) => p.trim())
          .filter(Boolean)
          .map((p) => ({ name: p, id: matchIngredient(p) }))
      : []
    const data: MenuData = {
      day,
      slot,
      dish: name.trim().slice(0, 60),
      ings: [...ings, ...pending],
      cook,
      ...pickedFrom,
    }
    if (await run(() => api.addItem<MenuData>('menu', data))) {
      showToast(t('📅 On the menu'))
      k.reload()
      onClose()
    }
  }

  return (
    <Sheet title={`${slotLabel?.emoji ?? ''} ${t(slotLabel?.label ?? 'Meal')}`} onClose={onClose}>
      <form className="form" onSubmit={save}>
        {!name && quick.length > 0 && (
          <div className="field">
            <span className="field-label">{t('Ideas from what we have')}</span>
            <div className="chips">
              {quick.map((s) => (
                <button key={s.dish.id} type="button" className="chip" onClick={() => pickDish(s.dish.id)}>
                  {s.missing.length ? '🛒' : '✅'} {dishName(s.dish)}
                </button>
              ))}
            </div>
          </div>
        )}
        <Field
          label={t('Dish')}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setPickedFrom({})
          }}
          placeholder={t('Nasi lemak, 番茄炒蛋…')}
          maxLength={60}
          autoFocus={!quick.length}
        />
        {matches.length > 0 && !pickedFrom.dishId && !pickedFrom.recipeId && (
          <div className="chips">
            {matches.map((m) => (
              <button key={m.key} type="button" className="chip" onClick={m.pick}>
                {m.label}
              </button>
            ))}
          </div>
        )}
        <div className="field">
          <span className="field-label">{t('Ingredients')}</span>
          {ings.length > 0 && (
            <div className="chips">
              {ings.map((ing, i) => {
                const ok = hasIng(ing, k.have)
                return (
                  <button
                    key={i}
                    type="button"
                    className={ok ? 'chip ing-chip have' : 'chip ing-chip need'}
                    onClick={() => setIngs((l) => l.filter((_, j) => j !== i))}
                    aria-label={t('Remove {name}', { name: showIng(ing) })}
                  >
                    {ok ? '✓' : '🛒'} {ing.id && ING.has(ing.id) ? ingName(ing.id, lang) : ing.name} ×
                  </button>
                )
              })}
            </div>
          )}
          <div className="pantry-add-row">
            <input
              className="input"
              value={ingText}
              onChange={(e) => setIngText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addIng())}
              placeholder={t('Add an ingredient…')}
              aria-label={t('Add an ingredient')}
            />
            <button type="button" className="button" onClick={addIng} disabled={!ingText.trim()}>
              ＋
            </button>
          </div>
        </div>
        {k.partner && (
          <div className="field">
            <span className="field-label">{t('Who cooks')}</span>
            <div className="chips">
              {[k.me, k.partner.id].map((id) => (
                <button key={id} type="button" className={id === cook ? 'chip selected' : 'chip'} onClick={() => setCook(id)}>
                  🧑‍🍳 {nameOf(k, id)}
                </button>
              ))}
            </div>
          </div>
        )}
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Put on the menu')}
        </button>
      </form>
    </Sheet>
  )
}
