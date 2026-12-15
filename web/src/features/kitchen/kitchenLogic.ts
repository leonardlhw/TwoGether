import { addDays, daysBetween } from '../../lib/dates'
import type { ISODate, Item } from '../../lib/types'
import { DISHES, type Dish, type MenuSlot, type Style } from './dishes'
import { BASICS, ING, matchIngredient, PORK, SEAFOOD, type PlaceId } from './ingredients'

/** Something in our kitchen: what, where, how much, until when. */
export interface PantryData {
  name: string
  /** The known ingredient it is (from ingredients.ts), if we know it. */
  ing?: string | null
  /** A place id (fridge, freezer…) or a place we named ourselves. */
  place: PlaceId | string
  qty?: string
  /** Best before ('' or missing: not tracked). */
  expires?: ISODate | ''
  /** Always keep some: when it runs out it goes on the shopping list (and stays here as "out"). */
  staple?: boolean
  /** Leftovers of a dish we cooked (eat soon; not an ingredient). */
  leftover?: boolean
  /** A staple that ran out. */
  out?: boolean
}

/** One ingredient of a dish: a known one (id) or just a name. */
export interface DishIng {
  name: string
  id?: string | null
  qty?: string
}

/** A dish on our menu: for which day and meal, who cooks, what goes in it. */
export interface MenuData {
  /** '' for a request not planned yet. */
  day: ISODate | ''
  slot: MenuSlot
  dish: string
  dishId?: string
  recipeId?: string
  ings: DishIng[]
  /** Who's cooking (member id). */
  cook?: string
  note?: string
  /** Cooked. */
  done?: boolean
  /** "I want to eat this!": asked by the partner, waiting to be planned. */
  request?: boolean
  requestedBy?: string
  /** How it was, given by whoever didn't cook: 3 loved it, 2 fine, 1 meh. */
  rating?: 0 | 1 | 2 | 3
}

/** A dish we've cooked or want to keep: ingredients and steps. */
export interface RecipeData {
  name: string
  style?: Style | ''
  ings: DishIng[]
  /** One step per line. */
  steps: string
  mins?: number
  spice?: 0 | 1 | 2 | 3
  photoId?: string | null
  /** Saved from a suggested dish. */
  dishId?: string
}

/** What one of us won't eat, and how spicy is OK. One per person. */
export interface TasteData {
  /** Ingredient ids, or groups: 'pork', 'beef', 'mutton', 'seafood'. */
  avoid: string[]
  /** The most we like: 0 not spicy … 3 very. */
  spice: 0 | 1 | 2 | 3
}

/** A cooking timer: both phones are told when it's up. */
export interface TimerData {
  label: string
  endsAt: string
  dish?: string
}

export const AVOID_GROUPS: { id: string; emoji: string; label: string }[] = [
  { id: 'pork', emoji: '🐷', label: 'No pork' },
  { id: 'beef', emoji: '🐮', label: 'No beef' },
  { id: 'mutton', emoji: '🐑', label: 'No mutton' },
  { id: 'seafood', emoji: '🦐', label: 'No seafood' },
]
/** Common dislikes to tap instead of typing. */
export const AVOID_COMMON = ['coriander', 'spring_onion', 'bitter_gourd', 'brinjal', 'okra', 'mushroom', 'peanut', 'bean_sprout', 'salted_fish']

const norm = (s: string) => s.trim().toLowerCase()

/** What we have right now: known ingredients, and the names of ones we don't know. */
export interface Have {
  ids: Set<string>
  names: Set<string>
}

export function haveFrom(pantry: Item<PantryData>[]): Have {
  const ids = new Set<string>()
  const names = new Set<string>()
  for (const p of pantry) {
    if (p.data.out || p.data.leftover) continue
    const id = p.data.ing ?? matchIngredient(p.data.name)
    if (id) ids.add(id)
    names.add(norm(p.data.name))
  }
  return { ids, names }
}

/** Do we have this ingredient? Salt, sugar, oil and water always. */
export function hasIng(ing: DishIng | string, have: Have): boolean {
  const id = typeof ing === 'string' ? ing : (ing.id ?? matchIngredient(ing.name))
  if (id && (BASICS.has(id) || have.ids.has(id))) return true
  return typeof ing !== 'string' && have.names.has(norm(ing.name))
}

/** A known dish's ingredients, ready for a menu or a recipe. */
export function dishIngs(dish: Dish): DishIng[] {
  return dish.ings.map((id) => ({ name: ING.get(id)?.en ?? id, id }))
}

/** Turn typed names into ingredients, knowing which are known ones. */
export function toIngs(names: string[]): DishIng[] {
  return names
    .map((n) => n.trim())
    .filter(Boolean)
    .map((name) => ({ name, id: matchIngredient(name) }))
}

/** Days until it expires (negative: already past), or null if not tracked. */
export function daysLeft(expires: string | undefined, today: ISODate): number | null {
  return expires ? daysBetween(today, expires) : null
}

/** Things expiring within `within` days (or already past), soonest first. */
export function expiringSoon(pantry: Item<PantryData>[], today: ISODate, within = 2): Item<PantryData>[] {
  return pantry.filter((p) => !p.data.out && p.data.expires && daysBetween(today, p.data.expires) <= within).sort((a, b) => (a.data.expires ?? '').localeCompare(b.data.expires ?? ''))
}

/** A sensible best-before for something just put away: the freezer keeps meat and fish for months. */
export function defaultExpiry(ing: string | null | undefined, place: string, today: ISODate): ISODate | '' {
  const known = ing ? ING.get(ing) : undefined
  if (!known || !known.days) return ''
  if (place === 'freezer') return addDays(today, known.cat === 'meat' || known.cat === 'seafood' ? 90 : Math.max(30, known.days * 3))
  if (known.days >= 180) return ''
  return addDays(today, known.days)
}

/** Would one of us not eat this dish? Returns why (an avoided ingredient or group), or null. */
export function avoidReason(ings: string[], avoid: Set<string>): string | null {
  for (const i of ings) {
    if (avoid.has(i)) return i
    if (avoid.has('pork') && (PORK.has(i) || i === 'hua_tiao')) return 'pork'
    if (avoid.has('beef') && i === 'beef') return 'beef'
    if (avoid.has('mutton') && i === 'mutton') return 'mutton'
    if (avoid.has('seafood') && SEAFOOD.has(i) && i !== 'oyster_sauce' && i !== 'fish_sauce' && i !== 'belacan') return 'seafood'
  }
  return null
}

export interface Suggestion {
  dish: Dish
  /** Ingredients needed and not at home (ids). */
  missing: string[]
  /** How many of its ingredients we have. */
  have: number
  /** How many things it uses that expire soon. */
  expiring: number
  /** Missing ones that the shop downstairs may not have. */
  rare: number
}

export interface SuggestOptions {
  have: Have
  style?: Style | null
  slot?: MenuSlot | null
  /** What either of us won't eat. */
  avoid?: Set<string>
  /** The least spicy of us. */
  maxSpice?: number
  /** Known ingredients that expire soon: dishes using them come first. */
  expiring?: Set<string>
  /** Only dishes ready in this many minutes. */
  quick?: number
  dishes?: Dish[]
}

/**
 * Dishes we can cook, best first: fewest things to buy, then using what expires soon, then most of
 * what we have. Dishes either of us won't eat, or too spicy for one of us, are left out.
 */
export function suggest(opts: SuggestOptions): Suggestion[] {
  const out: Suggestion[] = []
  for (const dish of opts.dishes ?? DISHES) {
    if (opts.style && dish.style !== opts.style) continue
    if (opts.slot && !dish.slots.includes(opts.slot)) continue
    if (opts.quick && dish.mins > opts.quick) continue
    if (opts.maxSpice !== undefined && dish.spice > opts.maxSpice) continue
    if (opts.avoid?.size && avoidReason(dish.ings, opts.avoid)) continue
    const missing = dish.ings.filter((i) => !hasIng(i, opts.have))
    out.push({
      dish,
      missing,
      have: dish.ings.length - missing.length,
      expiring: dish.ings.filter((i) => opts.expiring?.has(i)).length,
      rare: missing.filter((i) => ING.get(i)?.rare).length,
    })
  }
  return out.sort((a, b) => a.missing.length - b.missing.length || b.expiring - a.expiring || a.rare - b.rare || b.have - a.have || a.dish.mins - b.dish.mins)
}

/** Ready now (nothing to buy), and a quick trip downstairs (a few common things). */
export function groupSuggestions(list: Suggestion[], shopMax = 3): { ready: Suggestion[]; shop: Suggestion[] } {
  return {
    ready: list.filter((s) => s.missing.length === 0),
    // Worth a trip only if we already have the heart of it: at least half, and nothing hard to find.
    shop: list.filter((s) => s.missing.length > 0 && s.missing.length <= shopMax && s.rare === 0 && s.have >= s.missing.length),
  }
}

/** "Pick for me": one of the good ones, the best more likely. */
export function pickOne(list: Suggestion[], random = Math.random): Suggestion | null {
  const pool = list.slice(0, 12)
  if (!pool.length) return null
  const weights = pool.map((s) => 1 / (1 + s.missing.length) + (s.expiring ? 0.5 : 0))
  let r = random() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i]
    if (r <= 0) return pool[i]
  }
  return pool[pool.length - 1]
}

/** What to buy for these menu dishes: each missing ingredient once, minus what's already on the list. */
export function toBuyFor(menu: Item<MenuData>[], have: Have, onList: string[]): DishIng[] {
  const listed = new Set(onList.map((n) => matchIngredient(n) ?? norm(n)))
  const seen = new Set<string>()
  const out: DishIng[] = []
  for (const m of menu) {
    if (m.data.done || m.data.request) continue
    for (const ing of m.data.ings) {
      if (hasIng(ing, have)) continue
      const id = ing.id ?? matchIngredient(ing.name)
      const key = id ?? norm(ing.name)
      if (seen.has(key) || listed.has(key)) continue
      seen.add(key)
      out.push({ name: ing.name, id })
    }
  }
  return out
}

/** The things in the kitchen a dish uses (to take out when it's cooked). */
export function usedBy(ings: DishIng[], pantry: Item<PantryData>[]): Item<PantryData>[] {
  const ids = new Set(ings.map((i) => i.id ?? matchIngredient(i.name)).filter((x): x is string => !!x && !BASICS.has(x)))
  const names = new Set(ings.map((i) => norm(i.name)))
  return pantry.filter((p) => !p.data.out && ((p.data.ing && ids.has(p.data.ing)) || names.has(norm(p.data.name)) || (!p.data.ing && ids.has(matchIngredient(p.data.name) ?? ''))))
}

/** Things that keep (sauces, spices, rice…): not used up by one dish. */
export function lasts(p: PantryData): boolean {
  const known = p.ing ? ING.get(p.ing) : undefined
  return !!p.staple || (!!known && (known.days === 0 || known.days >= 90 || known.cat === 'sauce' || known.cat === 'spice'))
}

/** Times we've cooked a dish (by recipe, known dish or name). */
export function timesCooked(menu: Item<MenuData>[], match: { recipeId?: string; dishId?: string; name: string }): number {
  const name = norm(match.name)
  return menu.filter((m) => m.data.done && ((match.recipeId && m.data.recipeId === match.recipeId) || (match.dishId && m.data.dishId === match.dishId) || norm(m.data.dish) === name)).length
}

/** A saved recipe as a dish we can suggest (its ingredients that we know). */
export function recipeAsDish(r: Item<RecipeData>): Dish {
  return {
    id: `r:${r.id}`,
    en: r.data.name,
    zh: r.data.name,
    style: (r.data.style || 'chinese') as Style,
    slots: ['breakfast', 'lunch', 'dinner', 'snack'],
    spice: r.data.spice ?? 0,
    mins: r.data.mins ?? 30,
    ings: r.data.ings.map((i) => i.id ?? matchIngredient(i.name)).filter((x): x is string => !!x && !BASICS.has(x)),
  }
}

/** Both of us: everything either avoids, and the least spice either likes. */
export function combinedTaste(tastes: Item<TasteData>[]): {
  avoid: Set<string>
  maxSpice: number | undefined
} {
  const avoid = new Set(tastes.flatMap((t) => t.data.avoid ?? []))
  const spices = tastes.map((t) => t.data.spice).filter((s) => typeof s === 'number')
  return { avoid, maxSpice: spices.length ? Math.min(...spices) : undefined }
}

/** The days of the week a day is in, Monday first. */
export function weekOf(day: ISODate): ISODate[] {
  const d = new Date(`${day}T12:00:00`)
  const monday = addDays(day, -((d.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

// ───── Make a meal: dishes to share with rice (两菜一汤) ─────

export type Course = 'main' | 'veg' | 'soup'
/** Styles where dinner is rice with a few shared dishes. */
export const MEAL_STYLES: Style[] = ['chinese', 'malay', 'nyonya', 'indian']
/** One-plate meals (rice, noodles, bread) aren't shared dishes. Glass noodles are a side. */
const ONE_PLATE = new Set(['rice', 'glutinous_rice', 'yellow_mee', 'egg_noodle', 'kuey_teow', 'bee_hoon', 'instant_noodle', 'pasta', 'mee_sua', 'bread', 'roti_canai', 'oats', 'thosai_batter'])
/** Flavourings, not the dish's protein. */
const NOT_PROTEIN = new Set(['dried_shrimp', 'anchovies', 'salted_fish', 'shrimp_paste'])

/** Is this a meat/fish dish, a vegetable (tofu, egg) dish or a soup, to eat with rice? Null if not. */
export function courseOf(dish: Dish): Course | null {
  if (dish.style === 'sweet' || dish.style === 'western' || dish.style === 'mamak') return null
  if (!dish.slots.includes('lunch') && !dish.slots.includes('dinner')) return null
  if (dish.ings.some((i) => ONE_PLATE.has(i)) || /porridge|粥/i.test(dish.en + dish.zh)) return null
  if (/soup|汤|tom yam|rasam/i.test(`${dish.en} ${dish.zh} ${dish.id}`)) return 'soup'
  const protein = dish.ings.some((i) => {
    const cat = ING.get(i)?.cat
    return (cat === 'meat' || cat === 'seafood') && !NOT_PROTEIN.has(i)
  })
  return protein ? 'main' : 'veg'
}

export type Meal = { course: Course; pick: Suggestion | null }[]

/**
 * Pick one dish for a course from ranked suggestions (best first): one of the best few, so asking
 * again gives something different. `skip` = dishes already on the table.
 */
export function pickCourse(list: Suggestion[], course: Course, style: Style, skip: Set<string>, random = Math.random): Suggestion | null {
  const ok = (s: Suggestion) => courseOf(s.dish) === course && !skip.has(s.dish.id) && s.rare === 0
  let pool = list.filter((s) => s.dish.style === style && ok(s))
  // Few soups in some styles: any rice-style soup will do.
  if (!pool.length && course === 'soup') pool = list.filter((s) => MEAL_STYLES.includes(s.dish.style) && ok(s))
  if (!pool.length) return null
  const best = pool.slice(0, 4)
  return best[Math.floor(random() * best.length)]
}

/** A meal for two: a meat or fish dish, a vegetable dish and a soup (plus any extra courses). */
export function makeMeal(list: Suggestion[], style: Style, courses: Course[] = ['main', 'veg', 'soup'], random = Math.random): Meal {
  const skip = new Set<string>()
  return courses.map((course) => {
    const pick = pickCourse(list, course, style, skip, random)
    if (pick) skip.add(pick.dish.id)
    return { course, pick }
  })
}

/** Things in the freezer this dish needs: take them out to defrost in time. */
export function toDefrost(ings: DishIng[], pantry: Item<PantryData>[]): Item<PantryData>[] {
  const ids = new Set(ings.map((i) => i.id ?? matchIngredient(i.name)).filter(Boolean))
  return pantry.filter((p) => !p.data.out && !p.data.leftover && p.data.place === 'freezer' && p.data.ing && ids.has(p.data.ing))
}

/** Leftovers still in the fridge, soonest to go first. */
export function leftovers(pantry: Item<PantryData>[]): Item<PantryData>[] {
  return pantry.filter((p) => p.data.leftover && !p.data.out).sort((a, b) => (a.data.expires || '9999').localeCompare(b.data.expires || '9999'))
}
