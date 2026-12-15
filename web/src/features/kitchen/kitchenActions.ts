import { api } from '../../lib/api'
import { todayISO } from '../../lib/dates'
import { getLang, t } from '../../lib/i18n'
import type { Item } from '../../lib/types'
import type { MealLogData } from '../meals/mealLogic'
import type { ShoppingData } from '../shopping/ShoppingScreen'
import { ING, ingName, matchIngredient, PLACES } from './ingredients'
import { defaultExpiry, lasts, type DishIng, type MenuData, type PantryData } from './kitchenLogic'

/** An ingredient's name to show: the known name in our language, or what was typed. */
export function showIng(ing: DishIng): string {
  return ing.id && ING.has(ing.id) ? ingName(ing.id, getLang()) : ing.name
}

export function placeLabel(place: string): string {
  const p = PLACES.find((x) => x.id === place)
  return p ? `${p.emoji} ${t(p.label)}` : `📦 ${place}`
}

/**
 * Put things on the shopping list (each once: not if it's already there and not bought). They
 * remember which ingredient they are, so ticking them puts them in the kitchen.
 */
export async function addToShopping(ings: DishIng[], list: Item<ShoppingData>[]): Promise<number> {
  const open = new Set(list.filter((i) => !i.data.done).map((i) => i.data.ing ?? matchIngredient(i.data.text) ?? i.data.text.trim().toLowerCase()))
  let added = 0
  for (const ing of ings) {
    const id = ing.id ?? matchIngredient(ing.name)
    const key = id ?? ing.name.trim().toLowerCase()
    if (open.has(key)) continue
    open.add(key)
    await api.addItem<ShoppingData>('shopping', {
      text: showIng({ ...ing, id }).slice(0, 80),
      done: false,
      ...(id ? { ing: id } : {}),
      kitchen: true,
    })
    added++
  }
  return added
}

/**
 * Bought: into the kitchen. A staple that ran out is back; anything else is added where it's
 * usually kept, with a best-before. Returns where it went (for a short message), or null.
 */
export async function putAway(item: ShoppingData, pantry: Item<PantryData>[]): Promise<string | null> {
  const id = item.ing ?? matchIngredient(item.text)
  if (!item.kitchen && !id) return null
  const known = id ? ING.get(id) : undefined
  const staple = pantry.find((p) => p.data.out && ((id && p.data.ing === id) || p.data.name.toLowerCase() === item.text.toLowerCase()))
  if (staple) {
    await api.updateItem<PantryData>(staple.id, {
      ...staple.data,
      out: false,
      expires: defaultExpiry(staple.data.ing, staple.data.place, todayISO()),
    })
    return placeLabel(staple.data.place)
  }
  const place = known?.place ?? 'fridge'
  await api.addItem<PantryData>('pantry', {
    name: item.text,
    ing: id,
    place,
    qty: '',
    expires: defaultExpiry(id, place, todayISO()),
  })
  return placeLabel(place)
}

/** Used up: gone from the kitchen. A staple stays as "out" and goes on the shopping list. */
export async function useUp(items: Item<PantryData>[], list: Item<ShoppingData>[]): Promise<void> {
  const restock: DishIng[] = []
  for (const p of items) {
    if (p.data.staple) {
      await api.updateItem<PantryData>(p.id, { ...p.data, out: true })
      restock.push({ name: p.data.name, id: p.data.ing })
    } else {
      await api.removeItem(p.id)
    }
  }
  if (restock.length) await addToShopping(restock, list)
}

/**
 * Cooked: the menu dish is done (or added, already done, when we cooked straight from an idea), the
 * ingredients picked are used up, and it can go in our food diary.
 */
export async function markCooked(opts: { menu: Item<MenuData> | null; draft: MenuData; used: Item<PantryData>[]; list: Item<ShoppingData>[]; diary: boolean; me: string }): Promise<void> {
  const cook = opts.menu?.data.cook ?? opts.draft.cook ?? opts.me
  if (opts.menu)
    await api.updateItem<MenuData>(opts.menu.id, {
      ...opts.menu.data,
      done: true,
      request: false,
      day: opts.menu.data.day || todayISO(),
    })
  else
    await api.addItem<MenuData>('menu', {
      ...opts.draft,
      day: opts.draft.day || todayISO(),
      done: true,
      cook,
    })
  await useUp(opts.used, opts.list)
  if (opts.diary) {
    const slot = opts.draft.slot === 'snack' ? 'snack' : opts.draft.slot
    const log: MealLogData & { cookedBy: string } = {
      date: todayISO(),
      slot,
      text: opts.draft.dish,
      who: 'both',
      place: t('Home'),
      photoId: null,
      rating: 0,
      cookedBy: cook,
    }
    await api.addItem('meal_log', { ...log, chat: false })
  }
}

/** Keeps what's useful about a used-up item (things that last stay unticked by default). */
export const usedByDefault = (p: Item<PantryData>) => !lasts(p.data)
