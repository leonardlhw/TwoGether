import { useState } from 'react'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { addDays, todayISO } from '../../lib/dates'
import { appLocale, getLang, t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import { usePhotoUrl } from '../../lib/photos'
import { showToast } from '../../lib/toast'
import { RATING_LABELS, RATINGS } from '../meals/mealLogic'
import { kitchenTips, MICROWAVE_IDS, microwaveSteps } from './appliances'
import { CookMode } from './CookMode'
import { minutesText, stepTimers } from './cookHelpers'
import type { MenuSlot } from './dishes'
import { addToShopping, markCooked, showIng, usedByDefault } from './kitchenActions'
import { hasIng, timesCooked, usedBy, type MenuData, type PantryData, type RecipeData } from './kitchenLogic'
import { draftOf, MENU_SLOTS, nameOf, slotNow, spiceText, styleOf, viewOf, type Kitchen, type Target } from './kitchenUi'

/**
 * One dish, opened from an idea, a recipe or our menu: what goes in it (have ✅ / buy 🛒), how to
 * cook it step by step, and what to do next: start cooking, put it on the menu, ask for it.
 */
export function DishSheet(props: { k: Kitchen; target: Target; onClose: () => void; onAnother?: () => void; onEdit?: () => void }) {
  const { k, target } = props
  const v = viewOf(target, k.recipes)
  const menuItem = target.kind === 'menu' ? target.item : null
  const [mode, setMode] = useState<'view' | 'plan' | 'cook' | 'cooked'>('view')
  const [doneSteps, setDoneSteps] = useState<Set<number>>(new Set())
  const [cookAt, setCookAt] = useState<{ at: number; timer: number } | null>(null)
  const missing = v.ings.filter((i) => !hasIng(i, k.have))
  const [buy, setBuy] = useState<Set<number>>(() => new Set(v.ings.map((_, i) => i).filter((i) => !hasIng(v.ings[i], k.have))))
  const { busy, error, run } = useSubmit()
  const style = styleOf(v.style)
  const cooked = timesCooked(k.menu, {
    recipeId: v.recipeId,
    dishId: v.dishId,
    name: v.name,
  })
  const photo = usePhotoUrl(v.photoId ?? null)
  const savedRecipe = v.dishId ? k.recipes.find((r) => r.data.dishId === v.dishId) : undefined
  // Our kitchen: electric stove + microwave. Steamed dishes can be done in the microwave.
  const canMicrowave = !!v.dishId && MICROWAVE_IDS.includes(v.dishId)
  const [way, setWay] = useState<'stove' | 'microwave'>('stove')
  const steps = canMicrowave && way === 'microwave' ? microwaveSteps(v.dishId, getLang()) : v.steps
  const tips = kitchenTips({
    dishId: v.dishId,
    ings: v.ings,
    pantry: k.pantry,
    microwave: canMicrowave && way === 'microwave',
    lang: getLang(),
  })

  async function shop() {
    const picked = v.ings.filter((_, i) => buy.has(i) && !hasIng(v.ings[i], k.have))
    let added = 0
    if (await run(async () => void (added = await addToShopping(picked, k.shopping)))) {
      showToast(added ? t('🛒 {n} added to the shopping list', { n: added }) : t('Already on the shopping list'))
      k.reload()
    }
  }

  async function ask() {
    const data: MenuData = {
      ...draftOf(v, slotNow(), '', k.partner?.id ?? k.me),
      request: true,
      requestedBy: k.me,
    }
    if (await run(() => api.addItem('menu', data))) {
      showToast(t('🥺 Asked {name} to cook it', { name: k.partner?.displayName ?? '' }))
      k.reload()
      props.onClose()
    }
  }

  async function saveRecipe() {
    const data: RecipeData = {
      name: v.name,
      style: v.style ?? '',
      ings: v.ings,
      steps: '',
      mins: v.mins,
      spice: (v.spice ?? 0) as RecipeData['spice'],
      dishId: v.dishId,
    }
    if (await run(() => api.addItem('recipe', data))) {
      showToast(t('📖 Saved to our recipes'))
      k.reload()
    }
  }

  async function remove() {
    if (menuItem && window.confirm(t('Take {name} off the menu?', { name: v.name })) && (await run(() => api.removeItem(menuItem.id)))) {
      k.reload()
      props.onClose()
    }
  }

  async function rate(r: 1 | 2 | 3) {
    if (menuItem && (await run(() => api.updateItem<MenuData>(menuItem.id, { ...menuItem.data, rating: r })))) {
      if (r === 3) celebrate(['😋', '💕', '✨'], null, 16)
      k.reload()
    }
  }

  if (mode === 'cook' || cookAt) {
    return (
      <CookMode
        name={v.name}
        ings={v.ings}
        steps={steps}
        tips={tips}
        have={k.have}
        initial={cookAt ?? undefined}
        onClose={() => {
          setMode('view')
          setCookAt(null)
        }}
        onDone={() => {
          setCookAt(null)
          setMode('cooked')
        }}
      />
    )
  }
  if (mode === 'cooked') {
    return <CookedSheet k={k} target={target} onClose={props.onClose} />
  }
  if (mode === 'plan') {
    return <PlanSheet k={k} target={target} onClose={() => setMode('view')} onSaved={props.onClose} />
  }

  const iCooked = menuItem?.data.cook === k.me
  const canRate = !!menuItem?.data.done && !iCooked && !menuItem.data.rating

  return (
    <Sheet title={v.name} onClose={props.onClose}>
      <div className="dish-sheet">
        {photo && <img className="dish-photo" src={photo} alt="" />}
        <div className="dish-meta">
          {style && (
            <span className="tag">
              {style.emoji} {t(style.label)}
            </span>
          )}
          {v.mins ? <span className="tag">⏱ {t('{n} min', { n: v.mins })}</span> : null}
          {v.spice ? <span className="tag">{spiceText(v.spice)}</span> : null}
          {cooked > 0 && <span className="tag good">👩‍🍳 {t('Cooked {n}×', { n: cooked })}</span>}
          {menuItem?.data.cook && <span className="tag">🧑‍🍳 {nameOf(k, menuItem.data.cook)}</span>}
        </div>

        {menuItem?.data.done && (
          <div className="dish-done">
            <p>
              ✅ {t('Cooked')}
              {menuItem.data.rating ? ` · ${RATINGS[menuItem.data.rating]} ${t(RATING_LABELS[menuItem.data.rating])}` : ''}
            </p>
            {canRate && (
              <div className="chips">
                {([3, 2, 1] as const).map((r) => (
                  <button key={r} type="button" className="chip" onClick={() => void rate(r)} disabled={busy}>
                    {RATINGS[r]} {t(RATING_LABELS[r])}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <section>
          <div className="dish-section-head">
            <h3>{t('Ingredients')}</h3>
            <span className={missing.length ? 'dish-status need' : 'dish-status ok'}>{missing.length ? t('🛒 Need {n}', { n: missing.length }) : t('✅ All at home')}</span>
          </div>
          <ul className="ing-list">
            {v.ings.map((ing, i) => {
              const ok = hasIng(ing, k.have)
              return (
                <li key={i} className={ok ? 'have' : 'need'}>
                  {ok ? (
                    <span className="ing-mark" aria-label={t('At home')}>
                      ✓
                    </span>
                  ) : (
                    <input
                      type="checkbox"
                      aria-label={t('Buy {name}', { name: showIng(ing) })}
                      checked={buy.has(i)}
                      onChange={(e) =>
                        setBuy((s) => {
                          const n = new Set(s)
                          if (e.target.checked) n.add(i)
                          else n.delete(i)
                          return n
                        })
                      }
                    />
                  )}
                  <span className="ing-name">{showIng(ing)}</span>
                  {ing.qty && <span className="muted small">{ing.qty}</span>}
                </li>
              )
            })}
          </ul>
          {missing.length > 0 && (
            <button type="button" className="button small dish-shop" onClick={() => void shop()} disabled={busy || buy.size === 0}>
              🛒{' '}
              {t('Add {n} to the shopping list', {
                n: [...buy].filter((i) => !hasIng(v.ings[i], k.have)).length,
              })}
            </button>
          )}
        </section>

        <section>
          <div className="dish-section-head">
            <h3>{t('How to cook')}</h3>
            {canMicrowave && (
              <Segmented
                label={t('Cook with')}
                value={way}
                onChange={(w) => {
                  setWay(w)
                  setDoneSteps(new Set())
                }}
                options={[
                  { value: 'stove', label: `🔥 ${t('Stove')}` },
                  { value: 'microwave', label: `📡 ${t('Microwave')}` },
                ]}
              />
            )}
          </div>
          {steps.length ? (
            <ol className="steps">
              {steps.map((s, i) => (
                <li key={i}>
                  <button
                    type="button"
                    className={doneSteps.has(i) ? 'step done' : 'step'}
                    aria-pressed={doneSteps.has(i)}
                    onClick={() =>
                      setDoneSteps((d) => {
                        const n = new Set(d)
                        if (n.has(i)) n.delete(i)
                        else n.add(i)
                        return n
                      })
                    }
                  >
                    <span className="step-num">{doneSteps.has(i) ? '✓' : i + 1}</span>
                    <span className="step-text">{s}</span>
                  </button>
                  {stepTimers(s).length > 0 && !doneSteps.has(i) && (
                    <div className="step-timers">
                      {stepTimers(s).map((m) => (
                        <button
                          key={m}
                          type="button"
                          className="chip step-timer"
                          onClick={() => setCookAt({ at: i + 1, timer: m })}
                          aria-label={t('Start {time} timer', { time: minutesText(m, getLang()) })}
                        >
                          ⏱ {minutesText(m, getLang())}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          ) : null}
          {steps.length > 0 && tips.length > 0 && (
            <ul className="kitchen-tips">
              {tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          )}
          {steps.length ? null : (
            <p className="muted small">
              {t('No steps yet.')}{' '}
              {props.onEdit && (
                <button type="button" className="link-button" onClick={props.onEdit}>
                  {t('Write them')}
                </button>
              )}
            </p>
          )}
        </section>

        {error && <p className="error">{error}</p>}

        {!menuItem?.data.done && (
          <div className="dish-cta">
            <button type="button" className="button primary big" onClick={() => setMode('cook')}>
              🍳 {t('Start cooking')}
            </button>
          </div>
        )}
        <div className="dish-actions">
          <div className="dish-actions-row">
            {menuItem && !menuItem.data.done ? (
              <button type="button" className="button" onClick={() => setMode('cooked')}>
                ✅ {t('Cooked it')}
              </button>
            ) : (
              <button type="button" className="button" onClick={() => setMode('plan')}>
                📅 {menuItem?.data.request ? t('Plan it') : t('Add to menu')}
              </button>
            )}
            {props.onAnother && (
              <button type="button" className="button" onClick={props.onAnother}>
                🎲 {t('Another')}
              </button>
            )}
            {menuItem && menuItem.data.request && !menuItem.data.done && (
              <button type="button" className="button" onClick={() => setMode('plan')}>
                📅 {t('Plan it')}
              </button>
            )}
          </div>
          <div className="dish-links">
            {target.kind === 'dish' && !savedRecipe && (
              <button type="button" className="link-button" onClick={() => void saveRecipe()} disabled={busy}>
                📖 {t('Save to our recipes')}
              </button>
            )}
            {target.kind !== 'menu' && k.partner && (
              <button type="button" className="link-button" onClick={() => void ask()} disabled={busy}>
                🥺 {t('Ask {name} to cook this', { name: k.partner.displayName })}
              </button>
            )}
            {props.onEdit && (
              <button type="button" className="link-button" onClick={props.onEdit}>
                ✏️ {t('Edit')}
              </button>
            )}
            {menuItem && (
              <button type="button" className="link-button danger-link" onClick={() => void remove()} disabled={busy}>
                {t('Remove from menu')}
              </button>
            )}
          </div>
        </div>
      </div>
    </Sheet>
  )
}

/** Put a dish on the menu: which day, which meal, who cooks. Also plans a request. */
export function PlanSheet(props: { k: Kitchen; target: Target; onClose: () => void; onSaved: () => void; day?: string; slot?: MenuSlot }) {
  const { k, target } = props
  const v = viewOf(target, k.recipes)
  const today = todayISO()
  const request = target.kind === 'menu' ? target.item : null
  const [day, setDay] = useState(props.day ?? today)
  const [slot, setSlot] = useState<MenuSlot>(props.slot ?? request?.data.slot ?? slotNow())
  const [cook, setCook] = useState(request?.data.cook ?? k.me)
  const { busy, error, run } = useSubmit()
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i))
  const dayLabel = (d: string, i: number) =>
    i === 0
      ? t('Today')
      : i === 1
        ? t('Tomorrow')
        : new Date(`${d}T12:00:00`).toLocaleDateString(appLocale(), {
            weekday: 'short',
            day: 'numeric',
          })

  async function save() {
    const ok = await run(() =>
      request
        ? api.updateItem<MenuData>(request.id, {
            ...request.data,
            day,
            slot,
            cook,
            request: false,
          })
        : api.addItem<MenuData>('menu', draftOf(v, slot, day, cook)),
    )
    if (ok) {
      showToast(t('📅 On the menu'))
      k.reload()
      props.onSaved()
    }
  }

  return (
    <Sheet title={`📅 ${v.name}`} onClose={props.onClose}>
      <div className="form">
        <div className="field">
          <span className="field-label">{t('Day')}</span>
          <div className="chips">
            {days.map((d, i) => (
              <button key={d} type="button" className={d === day ? 'chip selected' : 'chip'} onClick={() => setDay(d)}>
                {dayLabel(d, i)}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="field-label">{t('Meal')}</span>
          <div className="chips">
            {MENU_SLOTS.map((s) => (
              <button key={s.id} type="button" className={s.id === slot ? 'chip selected' : 'chip'} onClick={() => setSlot(s.id)}>
                {s.emoji} {t(s.label)}
              </button>
            ))}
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
        <button type="button" className="button primary" onClick={() => void save()} disabled={busy}>
          {busy ? t('Saving…') : t('Put on the menu')}
        </button>
      </div>
    </Sheet>
  )
}

/** Done cooking: what got used up, and into the food diary. */
function CookedSheet(props: { k: Kitchen; target: Target; onClose: () => void }) {
  const { k, target } = props
  const v = viewOf(target, k.recipes)
  const menuItem = target.kind === 'menu' ? target.item : null
  const used = usedBy(v.ings, k.pantry)
  const [picked, setPicked] = useState<Set<string>>(() => new Set(used.filter(usedByDefault).map((p) => p.id)))
  const [diary, setDiary] = useState(true)
  const [left, setLeft] = useState(false)
  const { busy, error, run } = useSubmit()

  async function save() {
    const draft = menuItem ? menuItem.data : draftOf(v, slotNow(), todayISO(), k.me)
    const ok = await run(() =>
      markCooked({
        menu: menuItem,
        draft,
        used: used.filter((p) => picked.has(p.id)),
        list: k.shopping,
        diary,
        me: k.me,
      }).then(async () => {
        // Some left over: keep it in the fridge as leftovers to eat by tomorrow.
        if (left) await api.addItem<PantryData>('pantry', { name: v.name.slice(0, 60), ing: null, place: 'fridge', qty: '', expires: addDays(todayISO(), 1), leftover: true })
      }),
    )
    if (ok) {
      celebrate(['🍳', '😋', '✨'], null, 18)
      showToast(t('Yum! Cooked {name} 🎉', { name: v.name }))
      k.reload()
      props.onClose()
    }
  }

  return (
    <Sheet title={`🎉 ${t('Cooked {name}!', { name: v.name })}`} onClose={props.onClose}>
      <div className="form">
        {used.length > 0 ? (
          <div className="field">
            <span className="field-label">{t('What did you use up?')}</span>
            <p className="field-hint">{t('Ticked ones come off the kitchen list. Staples go on the shopping list.')}</p>
            <ul className="ing-list">
              {used.map((p) => (
                <li key={p.id}>
                  <label className="check grow">
                    <input
                      type="checkbox"
                      checked={picked.has(p.id)}
                      onChange={(e) =>
                        setPicked((s) => {
                          const n = new Set(s)
                          if (e.target.checked) n.add(p.id)
                          else n.delete(p.id)
                          return n
                        })
                      }
                    />
                    {showIng({ name: p.data.name, id: p.data.ing })}
                    {p.data.staple && <span className="muted small"> · ⭐ {t('Staple')}</span>}
                  </label>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="muted">{t('Nothing from the kitchen list to take off.')}</p>
        )}
        <label className="check">
          <input type="checkbox" checked={diary} onChange={(e) => setDiary(e.target.checked)} />
          🍽️ {t('Add to our meal diary')}
        </label>
        <label className="check">
          <input type="checkbox" checked={left} onChange={(e) => setLeft(e.target.checked)} />
          🥡 {t('Some left over (keep it in the fridge)')}
        </label>
        {error && <p className="error">{error}</p>}
        <button type="button" className="button primary" onClick={() => void save()} disabled={busy}>
          {busy ? t('Saving…') : t('Done')}
        </button>
      </div>
    </Sheet>
  )
}
