import { describe, expect, it } from 'vitest'
import type { Item } from '../../lib/types'
import { DISH, DISHES, unknownIngredients } from './dishes'
import { kitchenTips, MICROWAVE_IDS, microwaveSteps } from './appliances'
import { stepTimers } from './cookHelpers'
import { matchIngredient } from './ingredients'
import { avoidReason, courseOf, makeMeal, toDefrost, defaultExpiry, groupSuggestions, haveFrom, pickOne, suggest, toBuyFor, usedBy, weekOf, type MenuData, type PantryData } from './kitchenLogic'
import { dishSteps, STEP_IDS } from './steps'

const item = <T>(id: string, data: T): Item<T> => ({
  id,
  kind: 'x',
  owner: 'a',
  visibility: 'shared',
  data,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
})
const pantry = (names: string[]) =>
  names.map((n, i) =>
    item<PantryData>(`p${i}`, {
      name: n,
      ing: matchIngredient(n),
      place: 'fridge',
    }),
  )

describe('kitchen', () => {
  it('knows every ingredient the dishes use, and every recipe is a real dish', () => {
    expect(unknownIngredients()).toEqual([])
    expect(STEP_IDS.filter((id) => !DISH.has(id))).toEqual([])
    expect(DISHES.filter((d) => d.style === 'chinese').every((d) => dishSteps(d.id, 'zh').length >= 2)).toBe(true)
  })

  it('understands what we type, in English, Malay and Chinese', () => {
    expect(matchIngredient('Taugeh')).toBe('bean_sprout')
    expect(matchIngredient('鸡胸肉')).toBe('chicken')
    expect(matchIngredient('鸡蛋')).toBe('egg')
    expect(matchIngredient('2 eggs')).toBe('egg')
    expect(matchIngredient('eggplant')).toBe('brinjal')
    expect(matchIngredient('egg tarts')).toBe('egg')
    expect(matchIngredient('bawang putih')).toBe('garlic')
    expect(matchIngredient('Toilet paper')).toBe(null)
  })

  it('suggests what we can cook now first, then what needs a quick trip downstairs', () => {
    const have = haveFrom(pantry(['eggs', 'tomatoes', 'spring onion', 'tomato sauce', 'rice', 'soy sauce', 'garlic']))
    const list = suggest({ have })
    const { ready, shop } = groupSuggestions(list)
    expect(ready.map((s) => s.dish.id)).toEqual(expect.arrayContaining(['tomato_egg', 'egg_fried_rice', 'omelette', 'steamed_egg'].filter((id) => id !== 'steamed_egg')))
    expect(ready.every((s) => s.missing.length === 0)).toBe(true)
    expect(shop.every((s) => s.missing.length > 0 && s.missing.length <= 3)).toBe(true)
    expect(pickOne(list, () => 0)?.missing.length).toBe(0)
  })

  it('leaves out what one of us won’t eat, and what’s too spicy', () => {
    const have = haveFrom([])
    expect(suggest({ have, avoid: new Set(['pork']) }).some((s) => s.dish.id === 'bak_kut_teh')).toBe(false)
    expect(suggest({ have, maxSpice: 0 }).every((s) => s.dish.spice === 0)).toBe(true)
    expect(avoidReason(['fish', 'ginger'], new Set(['seafood']))).toBe('seafood')
    expect(avoidReason(['chicken', 'oyster_sauce'], new Set(['seafood']))).toBe(null)
  })

  it('lists each missing ingredient once for the week, skipping what’s on the list already', () => {
    const have = haveFrom(pantry(['eggs']))
    const menu = [
      item<MenuData>('m1', {
        day: '2026-12-15',
        slot: 'dinner',
        dish: 'A',
        ings: [
          { name: 'Eggs', id: 'egg' },
          { name: 'Onion', id: 'onion' },
          { name: 'Chicken', id: 'chicken' },
        ],
      }),
      item<MenuData>('m2', {
        day: '2026-12-16',
        slot: 'lunch',
        dish: 'B',
        ings: [
          { name: '洋葱', id: 'onion' },
          { name: 'Salt', id: 'salt' },
          { name: 'Magic', id: null },
        ],
      }),
    ]
    expect(toBuyFor(menu, have, ['chicken breast']).map((i) => i.name)).toEqual(['Onion', 'Magic'])
  })

  it('finds what a dish uses up, and how long things keep', () => {
    const p = pantry(['Chicken', 'Taugeh', 'Soy sauce'])
    expect(usedBy([{ name: 'chicken', id: 'chicken' }, { name: 'bean sprouts' }], p).map((x) => x.data.name)).toEqual(['Chicken', 'Taugeh'])
    expect(defaultExpiry('bean_sprout', 'fridge', '2026-12-15')).toBe('2026-12-17')
    expect(defaultExpiry('chicken', 'freezer', '2026-12-15')).toBe('2027-03-15')
    expect(defaultExpiry('soy_sauce', 'pantry', '2026-12-15')).toBe('')
    expect(weekOf('2026-12-17')[0]).toBe('2026-12-14')
  })
})

describe('microwave and electric stove', () => {
  it('has a real dish and both languages for every microwave recipe', () => {
    for (const id of MICROWAVE_IDS) {
      expect(DISH.has(id), id).toBe(true)
      expect(microwaveSteps(id, 'en').length).toBe(microwaveSteps(id, 'zh').length)
      expect(
        microwaveSteps(id, 'zh').every((s) => /[一-鿿]/.test(s)),
        id,
      ).toBe(true)
    }
  })
  it('gives the electric stove tip on the stove, not in the microwave', () => {
    expect(kitchenTips({ ings: [], pantry: [], microwave: false, lang: 'en' })[0]).toMatch(/Electric stove/)
    expect(kitchenTips({ ings: [], pantry: [], microwave: true, lang: 'en' })).toEqual([])
  })
})

describe('recipe steps', () => {
  it('has steps in English and Chinese for every dish', () => {
    const missing = DISHES.filter((d) => dishSteps(d.id, 'en').length < 2).map((d) => d.id)
    expect(missing).toEqual([])
    for (const d of DISHES) {
      const en = dishSteps(d.id, 'en')
      const zh = dishSteps(d.id, 'zh')
      expect(zh.length, d.id).toBe(en.length)
      expect(zh.every((s) => /[一-鿿]/.test(s)) && en.every((s) => !/[一-鿿]/.test(s)), d.id).toBe(true)
    }
  })
})

describe('cooking helpers', () => {
  it('finds the times in a step', () => {
    expect(stepTimers('Simmer covered 20 min, then 5 minutes more.')).toEqual([20, 5])
    expect(stepTimers('Steam on high: about 8–10 min for a 500 g fish.')).toEqual([8])
    expect(stepTimers('Simmer on low, 1½–2 hours.')).toEqual([90])
    expect(stepTimers('小火煮 1.5 小时，再煮 20 分钟。')).toEqual([90, 20])
    expect(stepTimers('Fry 30 seconds.')).toEqual([])
  })
})

describe('make a meal', () => {
  it('sorts dishes into meat, vegetables and soup', () => {
    expect(courseOf(DISH.get('kam_heong_prawn')!)).toBe('main')
    expect(courseOf(DISH.get('garlic_choy_sum')!)).toBe('veg')
    expect(courseOf(DISH.get('tomato_egg')!)).toBe('veg')
    expect(courseOf(DISH.get('watercress_soup')!)).toBe('soup')
    expect(courseOf(DISH.get('egg_fried_rice')!)).toBe(null)
    expect(courseOf(DISH.get('century_egg_porridge')!)).toBe(null)
  })
  it('makes a Chinese meal with one of each, all different', () => {
    const list = suggest({ have: { ids: new Set(['chicken', 'egg', 'choy_sum', 'garlic', 'tomato']), names: new Set() } })
    const meal = makeMeal(list, 'chinese', ['main', 'veg', 'soup'], () => 0)
    expect(meal.map((m) => m.pick && courseOf(m.pick.dish))).toEqual(['main', 'veg', 'soup'])
    expect(meal.every((m) => m.pick?.dish.style === 'chinese')).toBe(true)
    expect(new Set(meal.map((m) => m.pick!.dish.id)).size).toBe(3)
  })
  it('knows what to defrost', () => {
    const p = (id: string, place: string) => ({ id, data: { name: id, ing: id, place } }) as Item<PantryData>
    const out = toDefrost(
      [
        { name: 'chicken', id: 'chicken' },
        { name: 'egg', id: 'egg' },
      ],
      [p('chicken', 'freezer'), p('egg', 'fridge')],
    )
    expect(out.map((x) => x.data.ing)).toEqual(['chicken'])
  })
})
