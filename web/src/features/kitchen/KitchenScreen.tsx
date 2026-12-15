import { useMemo, useState } from 'react'
import { Segmented } from '../../components/Segmented'
import { api } from '../../lib/api'
import { todayISO } from '../../lib/dates'
import { useItems, useLang } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import type { Space } from '../../lib/types'
import type { ShoppingData } from '../shopping/ShoppingScreen'
import { DishSheet } from './DishSheet'
import { MealSheet } from './MealSheet'
import { STYLES, type MenuSlot, type Style } from './dishes'
import {
  combinedTaste,
  expiringSoon,
  leftovers,
  makeMeal,
  MEAL_STYLES,
  type Meal,
  groupSuggestions,
  haveFrom,
  pickOne,
  recipeAsDish,
  suggest,
  type MenuData,
  type PantryData,
  type RecipeData,
  type Suggestion,
  type TasteData,
} from './kitchenLogic'
import { dishName, MENU_SLOTS, slotNow, spiceText, styleOf, type Kitchen, type Target } from './kitchenUi'
import { MenuView } from './MenuView'
import { PantryView } from './PantryView'
import { RecipesView } from './RecipesView'
import { TasteSheet } from './TasteSheet'
import { showIng } from './kitchenActions'
import { DISHES } from './dishes'

type Tab = 'cook' | 'have' | 'menu' | 'recipes'
const TAB_KEY = 'twogether.kitchenTab'

/**
 * Kitchen: what to cook with what we have (the main thing), what's in the kitchen and where, our
 * menu for the week, and our recipes. Everything here is shared between the two of us.
 */
export function KitchenScreen({ space }: { space: Space }) {
  useLang()
  const pantry = useItems<PantryData>('pantry')
  const menu = useItems<MenuData>('menu')
  const recipes = useItems<RecipeData>('recipe')
  const tastes = useItems<TasteData>('taste')
  const shopping = useItems<ShoppingData>('shopping')
  const [tab, setTabNow] = useState<Tab>(() => {
    try {
      return (localStorage.getItem(TAB_KEY) as Tab) || 'cook'
    } catch {
      return 'cook'
    }
  })
  const setTab = (next: Tab) => {
    setTabNow(next)
    try {
      localStorage.setItem(TAB_KEY, next)
    } catch {
      // not important
    }
  }
  const pantryList = pantry.data ?? []
  const k: Kitchen = {
    space,
    me: space.me,
    partner: space.members.find((m) => m.id !== space.me) ?? null,
    pantry: pantryList,
    menu: menu.data ?? [],
    recipes: recipes.data ?? [],
    tastes: tastes.data ?? [],
    shopping: shopping.data ?? [],
    have: useMemo(() => haveFrom(pantryList), [pantryList]),
    reload: () => {
      pantry.reload()
      menu.reload()
      recipes.reload()
      tastes.reload()
      shopping.reload()
    },
  }
  const requests = k.menu.filter((m) => m.data.request && !m.data.done).length

  return (
    <div className="stack kitchen">
      <Segmented
        label={t('Kitchen')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'cook', label: `🍳 ${t('Cook')}` },
          { value: 'have', label: `🥬 ${t('Have')}` },
          {
            value: 'menu',
            label: `📅 ${t('Menu')}${requests ? ` · ${requests}` : ''}`,
          },
          { value: 'recipes', label: `📖 ${t('Recipes')}` },
        ]}
      />
      {tab === 'cook' && <IdeasView k={k} onGoHave={() => setTab('have')} />}
      {tab === 'have' && <PantryView k={k} />}
      {tab === 'menu' && <MenuView k={k} />}
      {tab === 'recipes' && <RecipesView k={k} />}
    </div>
  )
}

const SHOW = 5

/** "What shall we cook?": dishes we can make now, and ones a quick trip downstairs away. */
function IdeasView({ k, onGoHave }: { k: Kitchen; onGoHave: () => void }) {
  const today = todayISO()
  const [slot, setSlot] = useState<MenuSlot | 'any'>(slotNow())
  const [style, setStyle] = useState<Style | 'all'>('all')
  const [quick, setQuick] = useState(false)
  const [open, setOpen] = useState<{ target: Target; picked?: boolean } | null>(null)
  const [more, setMore] = useState<{ ready: boolean; shop: boolean }>({
    ready: false,
    shop: false,
  })
  const [tastes, setTastes] = useState(false)
  const [meal, setMeal] = useState<{ meal: Meal; style: Style } | null>(null)
  const soon = expiringSoon(k.pantry, today).filter((p) => !p.data.leftover)
  const left = leftovers(k.pantry)
  const soonIds = new Set(soon.map((p) => p.data.ing).filter((x): x is string => !!x))
  const taste = combinedTaste(k.tastes)
  const list = suggest({
    have: k.have,
    slot: slot === 'any' ? null : slot,
    style: style === 'all' ? null : style,
    quick: quick ? 20 : undefined,
    avoid: taste.avoid,
    maxSpice: taste.maxSpice,
    expiring: soonIds,
    dishes: [...k.recipes.filter((r) => !r.data.dishId).map(recipeAsDish), ...DISHES],
  })
  const { ready, shop } = groupSuggestions(list)
  const empty = k.pantry.filter((p) => !p.data.out).length === 0

  function openSuggestion(s: Suggestion, picked = false) {
    if (s.dish.id.startsWith('r:')) {
      const recipe = k.recipes.find((r) => `r:${r.id}` === s.dish.id)
      if (recipe) return setOpen({ target: { kind: 'recipe', recipe }, picked })
    }
    setOpen({ target: { kind: 'dish', dish: s.dish }, picked })
  }

  // Meals: every lunch/dinner dish we could share with rice (not narrowed by the filters above).
  const mealList = meal ? suggest({ have: k.have, avoid: taste.avoid, maxSpice: taste.maxSpice, expiring: soonIds }) : []

  function openMeal() {
    const all = suggest({ have: k.have, avoid: taste.avoid, maxSpice: taste.maxSpice, expiring: soonIds })
    const s: Style = style !== 'all' && MEAL_STYLES.includes(style) ? style : 'chinese'
    setMeal({ meal: makeMeal(all, s), style: s })
  }

  function pick() {
    const s = pickOne([...ready, ...shop].length ? [...ready, ...shop] : list)
    if (s) openSuggestion(s, true)
  }

  return (
    <>
      <section className="card kitchen-hero">
        <button type="button" className="kitchen-taste" onClick={() => setTastes(true)} aria-label={t('Our tastes')}>
          ⚙️
        </button>
        <p className="kitchen-hero-emoji" aria-hidden>
          🍳
        </p>
        <h2>{t('What shall we cook?')}</h2>
        <p className="muted small">{empty ? t('Add what’s in your kitchen and we’ll suggest dishes you can cook.') : t('From what we have, plus a few things from downstairs.')}</p>
        <button type="button" className="button primary big" onClick={pick} disabled={!list.length}>
          🎲 {t('Pick for me')}
        </button>
        <button type="button" className="button kitchen-meal-button" onClick={openMeal}>
          🍚 {t('Make a meal')} <span className="muted small">· {t('2 dishes + soup')}</span>
        </button>
        <div className="kitchen-filters">
          <div className="chips scroll-chips" role="group" aria-label={t('Meal')}>
            <button type="button" className={slot === 'any' ? 'chip selected' : 'chip'} onClick={() => setSlot('any')}>
              {t('Any meal')}
            </button>
            {MENU_SLOTS.map((s) => (
              <button key={s.id} type="button" className={slot === s.id ? 'chip selected' : 'chip'} onClick={() => setSlot(s.id)}>
                {s.emoji} {t(s.label)}
              </button>
            ))}
          </div>
          <div className="chips scroll-chips" role="group" aria-label={t('Style')}>
            <button type="button" className={style === 'all' ? 'chip selected' : 'chip'} onClick={() => setStyle('all')}>
              {t('All styles')}
            </button>
            {STYLES.map((s) => (
              <button key={s.id} type="button" className={style === s.id ? 'chip selected' : 'chip'} onClick={() => setStyle(s.id)}>
                {s.emoji} {t(s.label)}
              </button>
            ))}
            <button type="button" className={quick ? 'chip selected' : 'chip'} onClick={() => setQuick(!quick)}>
              ⚡ {t('Quick (20 min)')}
            </button>
          </div>
        </div>
      </section>

      {empty && (
        <button type="button" className="card kitchen-nudge" onClick={onGoHave}>
          <span aria-hidden>🥬</span>
          <span>
            <strong>{t('Tell us what you have')}</strong>
            <span className="muted small">{t('Takes a minute: tap the things in your fridge.')}</span>
          </span>
          <span className="chevron">›</span>
        </button>
      )}

      {left.length > 0 && (
        <section className="card kitchen-leftovers">
          <h3>🥡 {t('Leftovers to finish')}</h3>
          <ul className="list">
            {left.map((p) => (
              <li key={p.id}>
                <div>
                  <p>{p.data.name}</p>
                  <span className={p.data.expires && p.data.expires <= today ? 'small expiry-text bad' : 'muted small'}>
                    {!p.data.expires ? '' : p.data.expires < today ? t('Past its day: check before eating') : p.data.expires === today ? t('Eat today') : t('Eat by tomorrow')}
                  </span>
                </div>
                <button type="button" className="button small" onClick={() => void api.removeItem(p.id).then(k.reload)}>
                  😋 {t('Finished')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {soon.length > 0 && (
        <p className="kitchen-soon">
          ⏰ {t('Use soon')}:{' '}
          {soon
            .slice(0, 4)
            .map((p) => showIng({ name: p.data.name, id: p.data.ing }))
            .join(t(', '))}
          <span className="muted"> · {t('dishes using them come first')}</span>
        </p>
      )}

      {ready.length > 0 && (
        <IdeaGroup title={`✅ ${t('Cook now')}`} hint={t('Everything is at home')} list={ready} showAll={more.ready} onMore={() => setMore((m) => ({ ...m, ready: true }))} onOpen={openSuggestion} />
      )}
      {shop.length > 0 && (
        <IdeaGroup
          title={`🛒 ${t('A quick trip downstairs')}`}
          hint={t('Buy 1–3 things')}
          list={shop}
          showAll={more.shop}
          onMore={() => setMore((m) => ({ ...m, shop: true }))}
          onOpen={openSuggestion}
        />
      )}
      {!ready.length && !shop.length && (
        <section className="card empty-state">
          <p className="empty-emoji">🤔</p>
          <p>{list.length ? t('Not much we can cook with what’s here yet.') : t('No dishes match. Try another meal or style.')}</p>
          {list.length > 0 && (
            <button type="button" className="button small" onClick={pick}>
              🎲 {t('Show me something anyway')}
            </button>
          )}
        </section>
      )}

      {open && <DishSheet k={k} target={open.target} onClose={() => setOpen(null)} onAnother={open.picked ? pick : undefined} />}
      {tastes && <TasteSheet k={k} onClose={() => setTastes(false)} />}
      {meal && !open && (
        <MealSheet
          k={k}
          list={mealList}
          meal={meal.meal}
          style={meal.style}
          onChange={(m, st) => setMeal({ meal: m, style: st })}
          onOpen={(dish) => setOpen({ target: { kind: 'dish', dish } })}
          onClose={() => setMeal(null)}
        />
      )}
    </>
  )
}

function IdeaGroup(props: { title: string; hint: string; list: Suggestion[]; showAll: boolean; onMore: () => void; onOpen: (s: Suggestion) => void }) {
  const shown = props.showAll ? props.list.slice(0, 30) : props.list.slice(0, SHOW)
  return (
    <section className="card idea-group">
      <div className="card-head">
        <h2>{props.title}</h2>
        <span className="muted small">{props.hint}</span>
      </div>
      <ul className="idea-list">
        {shown.map((s) => (
          <li key={s.dish.id}>
            <IdeaRow s={s} onOpen={() => props.onOpen(s)} />
          </li>
        ))}
      </ul>
      {!props.showAll && props.list.length > SHOW && (
        <button type="button" className="link-button idea-more" onClick={props.onMore}>
          {t('Show {n} more', { n: Math.min(30, props.list.length) - SHOW })}
        </button>
      )}
    </section>
  )
}

function IdeaRow({ s, onOpen }: { s: Suggestion; onOpen: () => void }) {
  const style = styleOf(s.dish.style)
  const isRecipe = s.dish.id.startsWith('r:')
  return (
    <button type="button" className="idea-row" onClick={onOpen}>
      <span className="idea-emoji" aria-hidden>
        {isRecipe ? '📖' : style?.emoji}
      </span>
      <span className="idea-main">
        <span className="idea-name">
          {dishName(s.dish)}
          {s.expiring > 0 && <span className="idea-flag"> ⏰</span>}
        </span>
        <span className="idea-sub">
          {s.missing.length === 0 ? (
            <span className="idea-ok">{t('All at home')}</span>
          ) : (
            <span className="idea-need">
              {t('Buy')}: {s.missing.map((id) => showIng({ name: id, id })).join(t(', '))}
            </span>
          )}
          <span className="muted">
            {' · '}⏱ {t('{n} min', { n: s.dish.mins })}
            {s.dish.spice ? ` · ${spiceText(s.dish.spice)}` : ''}
          </span>
        </span>
      </span>
      <span className="chevron" aria-hidden>
        ›
      </span>
    </button>
  )
}
