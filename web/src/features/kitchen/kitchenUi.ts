import { getLang, t } from '../../lib/i18n'
import type { Item, Member, Space } from '../../lib/types'
import { nowClock, slotForClock, SLOTS } from '../meals/mealLogic'
import type { ShoppingData } from '../shopping/ShoppingScreen'
import { DISH, STYLES, type Dish, type MenuSlot, type Style } from './dishes'
import { dishIngs, type DishIng, type Have, type MenuData, type PantryData, type RecipeData, type TasteData } from './kitchenLogic'
import { dishSteps } from './steps'

/** Everything the kitchen screens share: loaded once in KitchenScreen. */
export interface Kitchen {
  space: Space
  me: string
  partner: Member | null
  pantry: Item<PantryData>[]
  menu: Item<MenuData>[]
  recipes: Item<RecipeData>[]
  tastes: Item<TasteData>[]
  shopping: Item<ShoppingData>[]
  have: Have
  reload: () => void
}

export const MENU_SLOTS = SLOTS.filter((s) => s.id === 'breakfast' || s.id === 'lunch' || s.id === 'dinner' || s.id === 'snack') as { id: MenuSlot; emoji: string; label: string }[]

/** The meal it's time to think about now (late at night: tomorrow's breakfast is still far, so dinner). */
export function slotNow(): MenuSlot {
  const s = slotForClock(nowClock())
  return s === 'supper' ? 'snack' : s
}

export const dishName = (d: Dish) => (getLang() === 'zh' ? d.zh : d.en)
export const styleOf = (s: Style | '' | undefined) => STYLES.find((x) => x.id === s)
export const spiceText = (n: number | undefined) => (n ? '🌶️'.repeat(n) : '')

/** What a dish sheet shows, whatever it was opened from. */
export interface DishView {
  name: string
  ings: DishIng[]
  steps: string[]
  style?: Style | ''
  mins?: number
  spice?: number
  dishId?: string
  recipeId?: string
  photoId?: string | null
}

export type Target = { kind: 'dish'; dish: Dish } | { kind: 'recipe'; recipe: Item<RecipeData> } | { kind: 'menu'; item: Item<MenuData> }

const lines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.replace(/^\s*(\d+[.)、]|[-•*])\s*/, '').trim())
    .filter(Boolean)

export function viewOf(target: Target, recipes: Item<RecipeData>[]): DishView {
  const lang = getLang()
  if (target.kind === 'dish') {
    const d = target.dish
    return {
      name: dishName(d),
      ings: dishIngs(d),
      steps: dishSteps(d.id, lang),
      style: d.style,
      mins: d.mins,
      spice: d.spice,
      dishId: d.id,
    }
  }
  if (target.kind === 'recipe') {
    const r = target.recipe.data
    const own = lines(r.steps ?? '')
    return {
      name: r.name,
      ings: r.ings,
      steps: own.length ? own : dishSteps(r.dishId, lang),
      style: r.style,
      mins: r.mins,
      spice: r.spice,
      dishId: r.dishId,
      recipeId: target.recipe.id,
      photoId: r.photoId,
    }
  }
  const m = target.item.data
  const recipe = m.recipeId ? recipes.find((r) => r.id === m.recipeId) : undefined
  const dish = m.dishId ? DISH.get(m.dishId) : undefined
  const fromRecipe = recipe ? viewOf({ kind: 'recipe', recipe }, recipes) : null
  return {
    name: m.dish,
    ings: m.ings,
    steps: fromRecipe?.steps ?? dishSteps(m.dishId, lang),
    style: fromRecipe?.style ?? dish?.style,
    mins: fromRecipe?.mins ?? dish?.mins,
    spice: fromRecipe?.spice ?? dish?.spice,
    dishId: m.dishId,
    recipeId: m.recipeId,
    photoId: fromRecipe?.photoId,
  }
}

/** A menu dish to save from a view. */
export function draftOf(v: DishView, slot: MenuSlot, day: string, cook: string): MenuData {
  return {
    day,
    slot,
    dish: v.name,
    ings: v.ings,
    cook,
    ...(v.dishId ? { dishId: v.dishId } : {}),
    ...(v.recipeId ? { recipeId: v.recipeId } : {}),
  }
}

export const nameOf = (k: Kitchen, id: string | undefined) => (id === k.me ? t('Me') : (k.space.members.find((m) => m.id === id)?.displayName ?? ''))
