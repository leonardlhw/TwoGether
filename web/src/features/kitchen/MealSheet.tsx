import { useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { todayISO } from '../../lib/dates'
import { getLang, t } from '../../lib/i18n'
import { showToast } from '../../lib/toast'
import type { Dish } from './dishes'
import { STYLES, type Style } from './dishes'
import { ingName } from './ingredients'
import { addToShopping } from './kitchenActions'
import { MEAL_STYLES, pickCourse, type Course, type Meal, type MenuData, type Suggestion } from './kitchenLogic'
import { dishName, draftOf, slotNow, viewOf, type Kitchen } from './kitchenUi'

const COURSE: Record<Course, { emoji: string; label: string }> = {
  main: { emoji: '🍗', label: 'Meat or fish' },
  veg: { emoji: '🥬', label: 'Vegetables' },
  soup: { emoji: '🍲', label: 'Soup' },
}

/**
 * A whole home meal with rice in one go: a meat or fish dish, a vegetable dish and a soup, from what
 * we have (or nearly have). Swap any of them, then put it all on today's menu.
 */
export function MealSheet(props: { k: Kitchen; list: Suggestion[]; meal: Meal; style: Style; onChange: (meal: Meal, style: Style) => void; onOpen: (dish: Dish) => void; onClose: () => void }) {
  const { k, list, meal, style } = props
  const lang = getLang()
  const { busy, run } = useSubmit()
  const [added, setAdded] = useState(false)
  const picks = meal.map((m) => m.pick).filter((p): p is Suggestion => !!p)
  const missing = [...new Set(picks.flatMap((p) => p.missing))]
  const mins = Math.max(0, ...picks.map((p) => p.dish.mins))
  const slot = slotNow() === 'lunch' ? 'lunch' : 'dinner'

  function swap(i: number) {
    const skip = new Set(picks.map((p) => p.dish.id))
    const pick = pickCourse(list, meal[i].course, style, skip)
    if (pick)
      props.onChange(
        meal.map((m, j) => (j === i ? { ...m, pick } : m)),
        style,
      )
  }

  function remove(i: number) {
    props.onChange(
      meal.filter((_, j) => j !== i),
      style,
    )
  }

  function addCourse() {
    // 三菜一汤: one more meat or vegetable dish, whichever we have fewer of.
    const mains = meal.filter((m) => m.course === 'main').length
    const course: Course = mains <= meal.filter((m) => m.course === 'veg').length ? 'main' : 'veg'
    const pick = pickCourse(list, course, style, new Set(picks.map((p) => p.dish.id)))
    const at = meal.findIndex((m) => m.course === 'soup')
    const next = [...meal]
    next.splice(at < 0 ? next.length : at, 0, { course, pick })
    props.onChange(next, style)
  }

  function restyle(s: Style) {
    const skip = new Set<string>()
    const next = meal.map((m) => {
      const pick = pickCourse(list, m.course, s, skip)
      if (pick) skip.add(pick.dish.id)
      return { ...m, pick }
    })
    props.onChange(next, s)
  }

  async function shop() {
    let n = 0
    if (
      await run(
        async () =>
          void (n = await addToShopping(
            missing.map((id) => ({ name: ingName(id, 'en'), id })),
            k.shopping,
          )),
      )
    ) {
      showToast(n ? t('🛒 {n} added to the shopping list', { n }) : t('Already on the shopping list'))
      k.reload()
    }
  }

  async function plan() {
    const today = todayISO()
    const ok = await run(async () => {
      for (const p of picks) await api.addItem<MenuData>('menu', draftOf(viewOf({ kind: 'dish', dish: p.dish }, k.recipes), slot, today, k.me))
    })
    if (ok) {
      setAdded(true)
      showToast(slot === 'lunch' ? t('📅 On today’s lunch menu') : t('📅 On tonight’s menu'))
      k.reload()
    }
  }

  return (
    <Sheet title={`🍚 ${t('Make a meal')}`} onClose={props.onClose}>
      <div className="meal-sheet">
        <div className="chips scroll-chips">
          {STYLES.filter((s) => MEAL_STYLES.includes(s.id)).map((s) => (
            <button key={s.id} type="button" className={style === s.id ? 'chip selected' : 'chip'} onClick={() => restyle(s.id)}>
              {s.emoji} {t(s.label)}
            </button>
          ))}
        </div>

        <ul className="meal-courses">
          {meal.map((m, i) => (
            <li key={i} className="meal-course">
              <span className="meal-course-emoji" aria-hidden>
                {COURSE[m.course].emoji}
              </span>
              {m.pick ? (
                <button type="button" className="meal-course-main" onClick={() => props.onOpen(m.pick!.dish)}>
                  <span className="meal-course-label">{t(COURSE[m.course].label)}</span>
                  <span className="meal-course-name">{dishName(m.pick.dish)}</span>
                  <span className="idea-sub">
                    {m.pick.missing.length ? (
                      <span className="idea-need">
                        {t('Buy')}: {m.pick.missing.map((id) => ingName(id, lang)).join(t(', '))}
                      </span>
                    ) : (
                      <span className="idea-ok">{t('All at home')}</span>
                    )}
                    <span className="muted"> · ⏱ {t('{n} min', { n: m.pick.dish.mins })}</span>
                  </span>
                </button>
              ) : (
                <span className="meal-course-main muted small">
                  <span className="meal-course-label">{t(COURSE[m.course].label)}</span>
                  {t('Nothing fits right now')}
                </span>
              )}
              <div className="meal-course-actions">
                <button type="button" className="icon-button" onClick={() => swap(i)} aria-label={t('Swap {name}', { name: t(COURSE[m.course].label) })}>
                  🔄
                </button>
                {meal.length > 2 && (
                  <button type="button" className="icon-button" onClick={() => remove(i)} aria-label={t('Remove')}>
                    ✕
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>

        <div className="meal-sum">
          {meal.length < 4 && (
            <button type="button" className="link-button" onClick={addCourse}>
              ＋ {t('One more dish')}
            </button>
          )}
          <span className="muted small">
            ⏱ {t('About {n} min', { n: mins + 10 })} · {missing.length ? t('Buy {n} things', { n: missing.length }) : t('Everything is at home')}
          </span>
        </div>

        <div className="meal-actions">
          <button type="button" className="button primary big" onClick={() => void plan()} disabled={busy || !picks.length || added}>
            {added ? `✅ ${t('On the menu')}` : `📅 ${slot === 'lunch' ? t('Have it for lunch') : t('Have it tonight')}`}
          </button>
          {missing.length > 0 && (
            <button type="button" className="button" onClick={() => void shop()} disabled={busy}>
              🛒 {t('Add {n} to the shopping list', { n: missing.length })}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  )
}
