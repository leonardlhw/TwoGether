import type { DishIng, PantryData } from './kitchenLogic'
import { ingName } from './ingredients'
import type { Item } from '../../lib/types'

/**
 * Our kitchen has an electric stove and a microwave (no steamer needed). Steamed dishes get a
 * microwave way; every dish gets short tips for the electric stove and microwave shortcuts.
 * Steps are "English | 中文", like steps.ts.
 */
const MICROWAVE: Record<string, string[]> = {
  steamed_egg: [
    'Beat 3 eggs with 1.5 times as much warm water and a pinch of salt. Strain into a microwave-safe bowl. | 3 个鸡蛋加 1.5 倍温水和少许盐打散，过滤到可微波的碗里。',
    'Cover with a microwave-safe plate. Microwave on medium (50%) 3 min. | 盖上可微波的盘子，中火（50%）微波 3 分钟。',
    'Check: still runny in the middle? Add 30 seconds at a time until just set. | 看看中间还会流动吗？每次加 30 秒，直到刚好凝固。',
    'Rest 1 min, then top with soy sauce, sesame oil and spring onion. | 静置 1 分钟，淋酱油、麻油，撒青葱。',
  ],
  steamed_fish: [
    'Score the fish, lay on ginger slices on a microwave-safe plate. Add 1 tbsp water. | 鱼身划几刀，铺在姜片上，放可微波的盘子，加 1 汤匙水。',
    'Cover with a plate or microwave cling film (leave a gap). Microwave on high 4–5 min for a 500 g fish. | 盖上盘子或微波保鲜膜（留个缝），高火微波，500 克的鱼约 4–5 分钟。',
    'Flesh flakes at the thickest part? Done. If not, 30 seconds more. Pour away the water. | 最厚的地方能轻松拨开就熟了，不然再加 30 秒。倒掉盘里的水。',
    'Top with spring onion and ginger, pour over 2 tbsp very hot oil, then soy sauce mixed with a little sugar and hot water. | 放青葱姜丝，淋 2 汤匙热油，再淋上加了少许糖和热水的酱油。',
  ],
  steamed_chicken_mushroom: [
    'Soak mushrooms (hot water + 1 min in the microwave makes it quick). Slice. Mix chicken with mushrooms, ginger, oyster sauce, soy sauce, sesame oil and corn flour. | 香菇泡软（热水加微波 1 分钟更快），切片。鸡肉加香菇、姜、蚝油、酱油、麻油和生粉拌匀。',
    'Spread thin on a microwave-safe plate. Cover. Microwave on high 6 min. | 平铺在可微波的盘子上，盖好，高火微波 6 分钟。',
    'Stir, then 2–3 min more until the chicken is no longer pink. | 翻一翻，再微波 2–3 分钟到鸡肉不再粉红。',
  ],
  black_bean_ribs: [
    'Cut pork ribs small; rinse well. | 排骨剁小块，洗净。',
    'Mix with rinsed black beans, chopped garlic, soy sauce, sugar, corn flour and a little oil. Rest 15 min. | 加洗过的豆豉、蒜末、酱油、糖、生粉和少许油拌匀，腌 15 分钟。',
    'Spread in one layer on a microwave-safe plate, top with chili. Cover. Microwave on high 5 min. | 单层铺在可微波的盘子上，放辣椒，盖好，高火微波 5 分钟。',
    'Turn the ribs, then 4–5 min more until cooked through. | 翻面，再微波 4–5 分钟到熟透。',
  ],
  salted_fish_patty: [
    'Mix minced meat with soy sauce, corn flour, a little water and pepper; stir one way until sticky. | 肉碎加酱油、生粉、少许水和胡椒粉，朝一个方向搅到起胶。',
    'Press flat (thin is faster) on a microwave-safe plate; lay thin slices of salted fish on top. | 在可微波的盘子上压平（越薄越快），铺上咸鱼薄片。',
    'Cover. Microwave on high 5–6 min until no pink in the middle. Top with spring onion. | 盖好，高火微波 5–6 分钟，到中间没有粉红色。撒青葱。',
  ],
  garlic_steamed_prawn: [
    'Butterfly the prawns (cut along the back), lay on a microwave-safe plate. | 虾开背，排在可微波的盘子上。',
    'Mix chopped garlic with 2 tbsp oil in a small bowl; microwave 1 min until light golden. Spoon on the prawns. | 蒜末加 2 汤匙油放小碗，微波 1 分钟到微黄，铺在虾上。',
    'Cover. Microwave on high 2–3 min until the prawns turn pink. Drizzle soy sauce, add spring onion. | 盖好，高火微波 2–3 分钟到虾变红。淋酱油，撒青葱。',
  ],
}

export const MICROWAVE_IDS = Object.keys(MICROWAVE)

export function microwaveSteps(id: string | undefined, lang: 'en' | 'zh'): string[] {
  if (!id) return []
  return (MICROWAVE[id] ?? []).map((s) => {
    const [en, zh] = s.split(' | ')
    return (lang === 'zh' ? zh : en) ?? en
  })
}

const FRIED_RICE = ['egg_fried_rice', 'nasi_goreng_kampung', 'nasi_goreng_pattaya']

/** A few short tips for this dish in our kitchen (electric stove, microwave shortcuts). */
export function kitchenTips(opts: { dishId?: string; ings: DishIng[]; pantry: Item<PantryData>[]; microwave: boolean; lang: 'en' | 'zh' }): string[] {
  const { dishId, ings, pantry, microwave, lang } = opts
  const zh = lang === 'zh'
  const tips: string[] = []
  const ids = new Set(ings.map((i) => i.id).filter(Boolean))
  if (!microwave) {
    tips.push(
      zh
        ? '⚡ 电炉热得慢：先把锅烧 2–3 分钟再下油。“大火”就开到最大；关火后还会热，要停就把锅移开。'
        : '⚡ Electric stove: heat the pan 2–3 min before the oil. “High heat” means max. It stays hot after you switch off, so lift the pan off to stop cooking.',
    )
  }
  if (dishId && FRIED_RICE.includes(dishId)) {
    tips.push(zh ? '📡 没有隔夜饭？把热饭铺在盘上，不盖，微波 2 分钟去水气，炒起来就粒粒分明。' : '📡 No overnight rice? Spread fresh rice on a plate and microwave uncovered 2 min to dry it out.')
  }
  const frozen = pantry.filter((p) => !p.data.out && p.data.place === 'freezer' && p.data.ing && ids.has(p.data.ing))
  if (frozen.length) {
    const names = frozen
      .slice(0, 2)
      .map((p) => ingName(p.data.ing!, lang))
      .join(zh ? '、' : ', ')
    tips.push(zh ? `📡 ${names}还是冷冻的？用微波“解冻”功能，每 500 克约 4 分钟，中途翻面。` : `📡 ${names} still frozen? Use the microwave’s Defrost, about 4 min per 500 g, turning halfway.`)
  }
  if (ids.has('shiitake')) {
    tips.push(zh ? '📡 香菇泡得快：加热水，微波 1 分钟，再泡 10 分钟。' : '📡 Quick-soak mushrooms: cover with hot water, microwave 1 min, rest 10 min.')
  }
  if (ids.has('potato') && !microwave) {
    tips.push(zh ? '📡 马铃薯切块后先微波 3 分钟，煮的时间省一半。' : '📡 Microwave cut potatoes 3 min first to halve the cooking time.')
  }
  return tips
}
