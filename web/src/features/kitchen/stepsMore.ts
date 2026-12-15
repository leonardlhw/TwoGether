/**
 * How to cook the rest of our dishes (Malay, Indian, Mamak, Nyonya, Western, kuih and desserts).
 * Same format as steps.ts: short steps for 2 people, "English | 中文". Written for an electric
 * stove and a microwave (no oven): grilled and baked dishes use a frying pan instead.
 */
export const MORE_STEPS: Record<string, string[]> = {
  // ───── Malay ─────
  nasi_lemak: [
    'Wash 2 cups rice. Cook in the rice cooker with 1 cup santan, 1 cup water, a knotted pandan leaf, a slice of ginger and a pinch of salt. | 2 杯米洗净，加 1 杯椰浆、1 杯水、打结的香兰叶、一片姜和少许盐，放电饭锅煮。',
    'Sambal: soak 15 dried chilies in hot water 10 min, then blend with 6 shallots, 3 garlic and a little belacan. | 叁巴：15 条干辣椒用热水泡 10 分钟，加 6 颗红葱头、3 瓣蒜和少许峇拉煎打碎。',
    'Fry the paste in 4 tbsp oil on medium-low 10–15 min until dark red and the oil separates. Add tamarind water, sugar and salt to taste. | 用 4 汤匙油中小火炒辣椒酱 10–15 分钟，炒到深红出油。加亚参水、糖和盐调味。',
    'Fry anchovies and peanuts separately in oil until crisp; drain. | 江鱼仔和花生分开炸脆，沥油。',
    'Boil eggs 9 min (or fry them). Slice cucumber. | 鸡蛋煮 9 分钟（或煎蛋），黄瓜切片。',
    'Serve the rice with sambal, anchovies, peanuts, egg and cucumber. | 椰浆饭配叁巴、江鱼仔、花生、鸡蛋和黄瓜。',
  ],
  nasi_goreng_kampung: [
    'Pound or chop 3 shallots, 2 garlic and 3 bird’s eye chilies. Fry a handful of anchovies in oil until crisp; set aside half. | 3 颗红葱头、2 瓣蒜、3 条指天椒舂碎。一把江鱼仔炸脆，留一半备用。',
    'In the same oil, fry the pounded paste until fragrant. Push aside, scramble 2 eggs. | 用同一锅油爆香辣椒碎，推到一边，打入 2 个鸡蛋炒散。',
    'Add 2 bowls of cold overnight rice and fry on high, breaking up lumps. | 加 2 碗冷的隔夜饭，大火翻炒，把饭粒炒散。',
    'Add kangkung, a little soy sauce and salt; fry until the kangkung wilts. Top with the crispy anchovies. | 加蕹菜、少许酱油和盐，炒到菜软。撒上炸脆的江鱼仔。',
  ],
  ayam_masak_merah: [
    'Rub chicken pieces with turmeric and salt; fry until golden (it doesn’t need to be cooked through). Set aside. | 鸡块抹黄姜粉和盐，煎到金黄（不用全熟），盛起。',
    'Blend 10 soaked dried chilies with 5 shallots, 3 garlic and a thumb of ginger. | 10 条泡软的干辣椒加 5 颗红葱头、3 瓣蒜、一小块姜打碎。',
    'Fry the paste with a bruised lemongrass on medium-low 10 min until the oil separates. | 加一根拍扁的香茅，中小火炒辣椒酱 10 分钟到出油。',
    'Add 4 tbsp tomato sauce, a chopped tomato, sugar, salt and ½ cup water. Add the chicken. | 加 4 汤匙番茄酱、一个切块的番茄、糖、盐和半杯水，放入鸡块。',
    'Simmer covered 15 min, then uncovered until thick. Add sliced onion for the last 2 min. | 盖锅煮 15 分钟，再开盖收汁。最后 2 分钟加洋葱片。',
  ],
  ayam_masak_kicap: [
    'Rub chicken with turmeric and salt; fry until golden. Fry potato wedges until lightly golden. Set aside. | 鸡块抹黄姜粉和盐煎黄；马铃薯块煎到微黄，盛起。',
    'Fry sliced onion, garlic, ginger, star anise and cinnamon until fragrant. | 爆香洋葱片、蒜、姜、八角和肉桂。',
    'Add 4 tbsp kicap manis, 1 tbsp soy sauce and 1 cup water. Add chicken and potatoes. | 加 4 汤匙甜酱油、1 汤匙酱油和 1 杯水，放入鸡块和马铃薯。',
    'Simmer covered 20 min until the potatoes are soft and the sauce is glossy. | 盖锅焖 20 分钟，到马铃薯软、酱汁浓稠发亮。',
  ],
  rendang_daging: [
    'Blend 15 soaked dried chilies, 8 shallots, 4 garlic, ginger, galangal and fresh turmeric with a little water. | 15 条泡软的干辣椒、8 颗红葱头、4 瓣蒜、姜、南姜和黄姜加少许水打碎。',
    'Dry-fry 4 tbsp grated coconut in a pan on low until golden brown (kerisik). Pound or blend until oily. | 4 汤匙椰丝用小火干炒到金褐色（kerisik），舂到出油。',
    'Fry the paste with bruised lemongrass in oil 10 min. Add 500 g beef cubes and stir to coat. | 辣椒酱加拍扁的香茅炒 10 分钟，放入 500 克牛肉块拌匀。',
    'Add 2 cups santan, torn lime leaves, palm sugar and salt. Simmer on low, uncovered, stirring now and then, 1½–2 hours. | 加 2 杯椰浆、撕碎的柑叶、椰糖和盐，开盖小火慢煮 1.5–2 小时，不时翻拌。',
    'Stir in the kerisik. Keep cooking until almost dry and dark brown, stirring so it doesn’t stick. | 拌入炒椰丝，继续煮到几乎收干、颜色深褐，要一直翻免得粘锅。',
  ],
  rendang_ayam: [
    'Blend 12 soaked dried chilies, 6 shallots, 3 garlic and ginger. Dry-fry 3 tbsp grated coconut until golden; pound. | 12 条泡软的干辣椒、6 颗红葱头、3 瓣蒜和姜打碎。3 汤匙椰丝干炒到金黄，舂碎。',
    'Fry the paste with lemongrass and turmeric powder 10 min until fragrant. | 辣椒酱加香茅和黄姜粉炒 10 分钟到香。',
    'Add chicken pieces, 1½ cups santan, palm sugar and salt. Simmer uncovered 40 min. | 加鸡块、1.5 杯椰浆、椰糖和盐，开盖煮 40 分钟。',
    'Stir in the toasted coconut and cook until thick and the oil shows. | 拌入炒椰丝，煮到浓稠出油。',
  ],
  asam_pedas: [
    'Blend 10 soaked dried chilies, 6 shallots, 3 garlic and a little belacan. | 10 条泡软的干辣椒、6 颗红葱头、3 瓣蒜和少许峇拉煎打碎。',
    'Fry the paste with bruised lemongrass 8 min until the oil separates. | 加拍扁的香茅炒辣椒酱 8 分钟到出油。',
    'Add tamarind water (a walnut-size ball in 2 cups water, strained), sugar and salt. Bring to a boil. | 加亚参水（核桃大的亚参加 2 杯水，滤渣）、糖和盐，煮滚。',
    'Add okra and tomato; cook 3 min. Add fish pieces and simmer 6–8 min until cooked. Taste: sour, spicy, a little sweet. | 加羊角豆和番茄煮 3 分钟，再放鱼块煮 6–8 分钟到熟。味道要酸、辣、带点甜。',
  ],
  sambal_udang: [
    'Blend 10 soaked dried chilies, 5 shallots, 2 garlic and a little belacan. | 10 条泡软的干辣椒、5 颗红葱头、2 瓣蒜和少许峇拉煎打碎。',
    'Fry the paste in 4 tbsp oil on medium-low 10 min until dark and the oil separates. | 用 4 汤匙油中小火炒辣椒酱 10 分钟，到颜色变深出油。',
    'Add tamarind water, sugar and salt, then sliced onion. | 加亚参水、糖和盐，再放洋葱片。',
    'Add prawns and cook 3–4 min until they curl and turn pink. | 放虾煮 3–4 分钟，到虾卷起变红。',
  ],
  sambal_sotong: [
    'Clean squid and cut into rings. Blend 10 soaked dried chilies, 5 shallots, 2 garlic and a little belacan. | 苏东洗净切圈。10 条泡软的干辣椒、5 颗红葱头、2 瓣蒜和少许峇拉煎打碎。',
    'Fry the paste in 4 tbsp oil 10 min until the oil separates. Add tamarind water, sugar, salt and sliced onion. | 4 汤匙油炒辣椒酱 10 分钟到出油，加亚参水、糖、盐和洋葱片。',
    'Add squid and cook only 2–3 min so it stays tender. | 放苏东只煮 2–3 分钟，才不会老。',
  ],
  sambal_telur: [
    'Boil 4 eggs 9 min, peel, and fry in oil until the skin is golden and blistered. | 4 个鸡蛋煮 9 分钟剥壳，下油锅炸到表皮金黄起泡。',
    'Blend 8 soaked dried chilies, 4 shallots, 2 garlic and a little belacan; fry 10 min until the oil separates. | 8 条泡软的干辣椒、4 颗红葱头、2 瓣蒜和少许峇拉煎打碎，炒 10 分钟到出油。',
    'Add tamarind water, sugar, salt and sliced onion; cook 2 min. Add the eggs and coat well. | 加亚参水、糖、盐和洋葱片煮 2 分钟，放蛋拌匀。',
  ],
  ikan_goreng_kunyit: [
    'Score the fish. Rub with 1 tsp turmeric, ½ tsp chili powder and salt; rest 10 min. | 鱼身划几刀，抹 1 茶匙黄姜粉、半茶匙辣椒粉和盐，腌 10 分钟。',
    'Heat 1 cm of oil until hot (a pinch of flour sizzles). | 热约 1 厘米深的油（撒点面粉会滋滋响就够热）。',
    'Fry 4–5 min each side without moving it, until crisp and golden. Drain. | 每面煎 4–5 分钟，别乱翻，到酥脆金黄，沥油。',
  ],
  ayam_goreng_berempah: [
    'Blend 2 lemongrass, 4 shallots, 3 garlic and ginger. Mix with turmeric, chili powder, curry leaves and salt. | 2 根香茅、4 颗红葱头、3 瓣蒜和姜打碎，加黄姜粉、辣椒粉、咖喱叶和盐拌匀。',
    'Rub into chicken pieces; marinate at least 30 min. | 抹匀鸡块，腌至少 30 分钟。',
    'Toss with 2 tbsp corn flour. Deep-fry on medium 12–15 min until cooked and golden. | 拌 2 汤匙生粉，中火炸 12–15 分钟到熟透金黄。',
    'Fry the leftover spice bits in the oil until crisp and scatter on top. | 剩下的香料碎下油炸脆，撒在鸡上。',
  ],
  ayam_percik: [
    'Blend 2 lemongrass, 5 shallots, 3 garlic and 6 soaked dried chilies. Fry 8 min. | 2 根香茅、5 颗红葱头、3 瓣蒜和 6 条泡软的干辣椒打碎，炒 8 分钟。',
    'Add 1 cup santan, turmeric, sugar and salt; simmer until thick. This is the percik sauce. | 加 1 杯椰浆、黄姜粉、糖和盐，煮到浓稠，就是 percik 酱。',
    'Marinate chicken thighs in half the sauce 30 min. | 鸡腿用一半的酱腌 30 分钟。',
    'No oven: pan-fry on medium, covered, 8–10 min each side, brushing with sauce, until cooked and charred in spots. | 没有烤箱：用平底锅中火盖锅煎，每面 8–10 分钟，一边刷酱，煎到熟透带点焦香。',
    'Pour the rest of the sauce over to serve. | 淋上剩下的酱。',
  ],
  kari_ayam: [
    'Mix 4 tbsp curry powder with a little water into a paste. | 4 汤匙咖喱粉加少许水调成糊。',
    'Fry sliced onion, garlic, ginger, curry leaves, star anise and cinnamon until fragrant. Add the curry paste; fry 5 min until the oil separates. | 爆香洋葱片、蒜、姜、咖喱叶、八角和肉桂，加咖喱糊炒 5 分钟到出油。',
    'Add chicken and potato chunks; stir to coat. Add 1½ cups water and salt. | 放鸡块和马铃薯块拌匀，加 1.5 杯水和盐。',
    'Simmer covered 20 min. Add 1 cup santan and cook 5 min more without boiling hard. | 盖锅煮 20 分钟，加 1 杯椰浆再煮 5 分钟，别大滚。',
  ],
  udang_lemak_cili_api: [
    'Pound 6 bird’s eye chilies, 4 shallots and a little fresh turmeric (or ½ tsp powder). | 6 条指天椒、4 颗红葱头和少许黄姜（或半茶匙黄姜粉）舂碎。',
    'Fry the paste briefly with a bruised lemongrass, then add 1½ cups santan and ½ cup water. | 稍微炒香，加一根拍扁的香茅，倒入 1.5 杯椰浆和半杯水。',
    'Bring to a gentle simmer, season with salt and a little sugar. | 小火煮滚，加盐和少许糖调味。',
    'Add prawns and cook 3–4 min until pink. | 放虾煮 3–4 分钟到变红。',
  ],
  tom_yam: [
    'Boil 4 cups water with bruised lemongrass, galangal slices and torn lime leaves 5 min. | 4 杯水加拍扁的香茅、南姜片和撕碎的柑叶煮 5 分钟。',
    'Add sliced onion, tomato, mushrooms and 1–2 tbsp tom yam paste (or chili paste). | 加洋葱片、番茄、蘑菇和 1–2 汤匙冬炎酱（或辣椒酱）。',
    'Add prawns and squid; cook 3 min. | 放虾和苏东煮 3 分钟。',
    'Off the heat, add fish sauce, lime juice and smashed bird’s eye chilies. Taste: sour, salty, spicy. | 熄火后加鱼露、酸柑汁和拍扁的指天椒。味道要酸、咸、辣。',
  ],
  sayur_lodeh: [
    'Cut cabbage, long beans and carrot into pieces. Fry tofu and tempeh cubes until golden. | 包菜、长豆、红萝卜切块。豆腐和天贝切块煎黄。',
    'Pound 4 shallots, 2 garlic and a spoon of dried shrimp; fry with ½ tsp turmeric until fragrant. | 4 颗红葱头、2 瓣蒜和一匙虾米舂碎，加半茶匙黄姜粉爆香。',
    'Add 1 cup water and the carrot and long beans; cook 5 min. Add cabbage. | 加 1 杯水、红萝卜和长豆煮 5 分钟，再放包菜。',
    'Pour in 1½ cups santan, add tofu, tempeh and salt. Simmer 5 min. | 倒入 1.5 杯椰浆，加豆腐、天贝和盐，煮 5 分钟。',
  ],
  kangkung_belacan: [
    'Pound 3 shallots, 2 garlic, 2 chilies, a spoon of soaked dried shrimp and 1 tsp toasted belacan. | 3 颗红葱头、2 瓣蒜、2 条辣椒、一匙泡软的虾米和 1 茶匙烤过的峇拉煎舂碎。',
    'Heat the wok until very hot; fry the paste 1 min. | 锅烧到很热，炒辣椒碎 1 分钟。',
    'Add kangkung stems first, then the leaves. Fry on high 1–2 min with a splash of water and a pinch of sugar. | 先放蕹菜梗再放叶，大火炒 1–2 分钟，加一点水和少许糖。',
  ],
  terung_sambal: [
    'Cut brinjal into long pieces. Fry in oil (or microwave 4 min) until soft. Drain. | 茄子切长条，下油炸（或微波 4 分钟）到软，沥油。',
    'Fry pounded chilies, shallots, garlic, dried shrimp and belacan until dark and oily. | 炒舂碎的辣椒、红葱头、蒜、虾米和峇拉煎，到颜色变深出油。',
    'Add sugar and salt, then spoon over the brinjal. | 加糖和盐，淋在茄子上。',
  ],
  telur_dadar: [
    'Beat 3 eggs with chopped onion, sliced bird’s eye chili, spring onion and a pinch of salt. | 3 个鸡蛋加洋葱碎、指天椒片、青葱和少许盐打散。',
    'Heat 2 tbsp oil until hot. Pour in the eggs. | 2 汤匙油烧热，倒入蛋液。',
    'Fry until the edges are crisp, flip, and fry 1 min more. | 煎到边缘酥脆，翻面再煎 1 分钟。',
  ],
  sup_ayam: [
    'Fry sliced onion, garlic, ginger, star anise and cinnamon in a little oil until fragrant. | 少许油爆香洋葱片、蒜、姜、八角和肉桂。',
    'Add chicken pieces and 5 cups water. Boil, skim off the foam. | 放鸡块和 5 杯水煮滚，撇掉浮沫。',
    'Add potato and carrot chunks. Simmer 30 min. | 加马铃薯和红萝卜块，小火煮 30 分钟。',
    'Season with salt and pepper. Top with fried shallots and spring onion. | 加盐和胡椒粉调味，撒上炸葱和青葱。',
  ],
  sup_tulang: [
    'Blanch beef bones or beef in boiling water 3 min; rinse. | 牛骨或牛肉先汆烫 3 分钟，洗净。',
    'Fry onion, star anise and cinnamon. Add the beef and 6 cups water. | 爆香洋葱、八角和肉桂，加牛肉和 6 杯水。',
    'Simmer on low 1½ hours, topping up water if needed. | 小火煮 1.5 小时，水少了就加。',
    'Add potato, carrot and tomato; cook 20 min. Season with salt and pepper. | 加马铃薯、红萝卜和番茄煮 20 分钟，加盐和胡椒粉。',
  ],
  bubur_ayam: [
    'Wash ½ cup rice. Boil with 5 cups water, a few ginger slices and a chicken piece. | 半杯米洗净，加 5 杯水、几片姜和一块鸡肉煮。',
    'Simmer on low 40 min, stirring now and then, until creamy. | 小火煮 40 分钟，不时搅拌，煮到绵滑。',
    'Take out the chicken, shred it, and stir back in. Season with salt and pepper. | 鸡肉捞出撕丝，放回粥里，加盐和胡椒粉。',
    'Top with fried shallots and spring onion. | 撒上炸葱和青葱。',
  ],
  mee_rebus: [
    'Boil and peel 2 sweet potatoes; mash with 2 cups water. | 2 个番薯煮熟去皮，加 2 杯水压成泥。',
    'Fry pounded shallots and dried shrimp with 2 tbsp chili paste until fragrant. Add the sweet potato and 2 more cups water. | 舂碎的红葱头和虾米加 2 汤匙辣椒酱爆香，加番薯泥和 2 杯水。',
    'Simmer 15 min until thick; season with sugar and salt. | 煮 15 分钟到浓稠，加糖和盐调味。',
    'Blanch yellow mee and bean sprouts; put in bowls. Pour over the gravy. | 黄面和豆芽烫熟放碗里，淋上卤汁。',
    'Top with boiled egg, fried tofu, lime and fried shallots. | 放上水煮蛋、炸豆腐、酸柑和炸葱。',
  ],
  bihun_goreng: [
    'Soak bihun in warm water 10 min; drain. | 米粉用温水泡 10 分钟，沥干。',
    'Fry garlic and 1–2 tbsp chili paste. Add sliced chicken; fry until cooked. | 爆香蒜和 1–2 汤匙辣椒酱，放鸡肉片炒熟。',
    'Add cabbage and carrot; fry 1 min. Push aside and scramble 2 eggs. | 加包菜和红萝卜炒 1 分钟，推到一边炒散 2 个鸡蛋。',
    'Add bihun, soy sauce and a splash of water; toss until dry and even. | 加米粉、酱油和一点水，翻炒到均匀收干。',
  ],
  satay: [
    'Cut chicken into small strips. Blend lemongrass, shallots, garlic with turmeric, sugar and salt; marinate 1 hour (or overnight). | 鸡肉切小条。香茅、红葱头、蒜加黄姜粉、糖和盐打碎，腌 1 小时（或隔夜）。',
    'Thread onto skewers (soak bamboo skewers 10 min first). | 串上竹签（竹签先泡水 10 分钟）。',
    'No grill: pan-fry on medium-high with a little oil 3–4 min each side, brushing with oil, until charred at the edges. | 没有烤炉：平底锅中大火加少许油，每面煎 3–4 分钟，边刷油，煎到边缘带焦。',
    'Peanut sauce: blend roasted peanuts, fry with chili paste, add water, sugar and salt; simmer until thick. | 花生酱：烤花生打碎，加辣椒酱炒，加水、糖和盐，煮到浓稠。',
    'Serve with cucumber and onion. | 配黄瓜和洋葱。',
  ],
  roti_john: [
    'Mix minced meat with 2 eggs, chopped onion, salt and pepper. | 肉碎加 2 个鸡蛋、洋葱碎、盐和胡椒粉拌匀。',
    'Cut a baguette (or bread roll) in half lengthwise. | 法棍（或面包）横剖成两半。',
    'Pour the egg mix into a hot oiled pan, press the bread cut side down on top. Fry 3 min until the egg is set. | 蛋液倒进抹油的热锅，面包切面朝下压在上面，煎 3 分钟到蛋凝固。',
    'Flip, toast the back 1 min. Top with mayonnaise and chili sauce. | 翻面把背面烘 1 分钟，挤上美乃滋和辣椒酱。',
  ],
  ikan_bakar: [
    'Pound dried chilies, shallots, garlic, turmeric and a little belacan with salt and sugar. Fry 5 min. | 干辣椒、红葱头、蒜、黄姜和少许峇拉煎加盐和糖舂碎，炒 5 分钟。',
    'Score the fish and rub the paste all over and inside. | 鱼身划几刀，里外抹上辣椒酱。',
    'No grill: wrap in banana leaf or foil and cook in a covered frying pan on medium 8–10 min each side. | 没有烤炉：用香蕉叶或锡纸包好，平底锅盖锅中火每面 8–10 分钟。',
    'Serve with lime and sliced onion in kicap. | 配酸柑和泡在甜酱油里的洋葱。',
  ],

  // ───── Indian ─────
  indian_chicken_curry: [
    'Mix 4 tbsp meat curry powder with water into a paste. | 4 汤匙肉类咖喱粉加水调成糊。',
    'Fry cinnamon, star anise and curry leaves, then sliced onion until golden. Add garlic and ginger. | 爆香肉桂、八角和咖喱叶，再放洋葱片炒到金黄，加蒜和姜。',
    'Add the curry paste and chopped tomato; fry 5 min until the oil separates. | 加咖喱糊和番茄碎，炒 5 分钟到出油。',
    'Add chicken, potato and 1½ cups water. Simmer covered 20 min. | 放鸡块、马铃薯和 1.5 杯水，盖锅煮 20 分钟。',
    'Stir in ½ cup santan (or milk), salt; cook 3 min. | 拌入半杯椰浆（或牛奶）和盐，再煮 3 分钟。',
  ],
  dhal_curry: [
    'Rinse 1 cup dhal. Boil with 3 cups water and ½ tsp turmeric 20 min until soft. Add potato and carrot cubes for the last 10 min. | 1 杯扁豆洗净，加 3 杯水和半茶匙黄姜粉煮 20 分钟到软，最后 10 分钟加马铃薯和红萝卜丁。',
    'In another pan, fry mustard seeds (optional), dried chilies, curry leaves, sliced onion and garlic until golden. | 另一锅爆香芥末籽（可省）、干辣椒、咖喱叶、洋葱片和蒜，炒到金黄。',
    'Add chopped tomato; cook until soft. Pour everything into the dhal. | 加番茄碎煮软，全部倒进扁豆里。',
    'Simmer 5 min; season with salt. | 煮 5 分钟，加盐。',
  ],
  fish_curry: [
    'Mix 3 tbsp fish curry powder with water into a paste. Soak a walnut-size tamarind in 1 cup water; strain. | 3 汤匙鱼咖喱粉加水调糊。核桃大的亚参加 1 杯水泡开，滤渣。',
    'Fry curry leaves and sliced onion until soft; add the curry paste and fry 5 min until the oil separates. | 爆香咖喱叶和洋葱片，加咖喱糊炒 5 分钟到出油。',
    'Add tamarind water, 1 cup water, okra, brinjal and tomato. Simmer 8 min. | 加亚参水、1 杯水、羊角豆、茄子和番茄，煮 8 分钟。',
    'Add fish and ½ cup santan; cook gently 6 min. Season with salt and a little sugar. | 放鱼块和半杯椰浆，小火煮 6 分钟，加盐和少许糖。',
  ],
  mutton_curry: [
    'Rub mutton with curry powder and salt; marinate 20 min. | 羊肉抹咖喱粉和盐，腌 20 分钟。',
    'Fry cinnamon, star anise, curry leaves and onion until golden; add garlic, ginger and chopped tomato. | 爆香肉桂、八角、咖喱叶和洋葱到金黄，加蒜、姜和番茄碎。',
    'Add the mutton and fry 5 min. Add 3 cups water. | 放羊肉炒 5 分钟，加 3 杯水。',
    'Simmer covered 1 hour until tender. Add potato for the last 20 min. | 盖锅焖 1 小时到软，最后 20 分钟加马铃薯。',
  ],
  chicken_varuval: [
    'Marinate chicken with 3 tbsp curry powder, turmeric, salt and a little oil 20 min. | 鸡块加 3 汤匙咖喱粉、黄姜粉、盐和少许油腌 20 分钟。',
    'Fry lots of sliced onion and curry leaves until golden; add garlic and ginger. | 大量洋葱片和咖喱叶炒到金黄，加蒜和姜。',
    'Add the chicken and ½ cup water; cook covered 15 min. | 放鸡块和半杯水，盖锅煮 15 分钟。',
    'Uncover and fry on high until dry and dark. Finish with lots of crushed black pepper. | 开盖大火炒到收干颜色变深，最后撒大量黑胡椒碎。',
  ],
  egg_curry: [
    'Boil 4 eggs 9 min and peel. Boil potato cubes until just soft. | 4 个鸡蛋煮 9 分钟剥壳。马铃薯丁煮到刚软。',
    'Fry curry leaves and onion; add 3 tbsp curry powder paste and tomato; fry until the oil separates. | 爆香咖喱叶和洋葱，加 3 汤匙咖喱糊和番茄炒到出油。',
    'Add 1 cup water, potato and eggs; simmer 8 min. Add ½ cup santan and salt. | 加 1 杯水、马铃薯和鸡蛋煮 8 分钟，加半杯椰浆和盐。',
  ],
  potato_poriyal: [
    'Boil or microwave potato cubes until just soft (microwave covered 5 min). | 马铃薯丁煮或微波到刚软（盖着微波 5 分钟）。',
    'Fry curry leaves and sliced onion. Add ½ tsp turmeric and 1 tsp chili powder. | 爆香咖喱叶和洋葱片，加半茶匙黄姜粉和 1 茶匙辣椒粉。',
    'Add potatoes and salt; fry on medium until crisp at the edges. | 放马铃薯和盐，中火炒到边缘焦脆。',
  ],
  cabbage_poriyal: [
    'Shred cabbage finely. | 包菜切细丝。',
    'Fry dried chilies, curry leaves and sliced onion. Add a pinch of turmeric. | 爆香干辣椒、咖喱叶和洋葱片，加少许黄姜粉。',
    'Add cabbage and salt; fry 4–5 min until just soft. Stir in 3 tbsp grated coconut. | 放包菜和盐炒 4–5 分钟到刚软，拌入 3 汤匙椰丝。',
  ],
  rasam: [
    'Soak a walnut-size tamarind in 3 cups water; squeeze and strain. | 核桃大的亚参加 3 杯水泡开，挤一挤滤渣。',
    'Crush 4 garlic and 1 tsp black pepper. Boil with the tamarind water, chopped tomato and salt 10 min. | 4 瓣蒜和 1 茶匙黑胡椒拍碎，和亚参水、番茄碎、盐一起煮 10 分钟。',
    'Fry curry leaves (and mustard seeds) in a little oil; pour into the rasam. Serve hot, with rice or to drink. | 少许油爆香咖喱叶（和芥末籽），倒进汤里。趁热配饭或直接喝。',
  ],
  chicken_briyani: [
    'Marinate chicken with curry powder, ginger, garlic and salt 30 min. Wash 2 cups basmati rice. | 鸡块加咖喱粉、姜、蒜和盐腌 30 分钟。2 杯印度香米洗净。',
    'Fry lots of sliced onion in butter and oil until deep golden; take out half for topping. | 牛油加油把大量洋葱片炒到深金黄，盛起一半当配料。',
    'Add cinnamon, star anise, chicken and tomato to the pan; cook 15 min until thick. | 锅里加肉桂、八角、鸡块和番茄，煮 15 分钟到浓稠。',
    'Put the chicken and rice in the rice cooker with 2¾ cups water and salt; cook. | 鸡肉和米放进电饭锅，加 2.75 杯水和盐煮。',
    'Fluff and top with fried onion and coriander. | 拌松，撒上炸洋葱和芫荽。',
  ],
  thosai: [
    'Stir the thosai batter; add a little water if too thick (like pancake batter). | 多赛面糊搅匀，太浓就加点水（像松饼糊）。',
    'Heat a flat pan on medium, wipe with oil. Pour a ladle in the middle and spread outward in circles. | 平底锅中火烧热抹油，舀一勺面糊在中间，画圈往外推开。',
    'Drizzle oil around the edge; cook until the bottom is golden and crisp. Fold. | 边缘淋点油，煎到底部金黄酥脆，对折。',
    'Serve with dhal and coconut chutney (grated coconut blended with a little water and salt). | 配扁豆咖喱和椰子酱（椰丝加少许水和盐打碎）。',
  ],

  // ───── Mamak ─────
  roti_canai: [
    'Heat a flat pan on medium, no oil needed for frozen roti. | 平底锅中火烧热，冷冻印度煎饼不用放油。',
    'Cook the frozen roti 2 min each side until golden and puffed. | 冷冻煎饼每面煎 2 分钟，到金黄膨起。',
    'Scrunch it with your hands (careful, hot) to make it flaky. | 双手把饼拍松（小心烫），口感更酥。',
    'Serve with dhal curry and sliced onion. | 配扁豆咖喱和洋葱片。',
  ],
  roti_telur: [
    'Beat 1 egg with chopped onion and salt. | 1 个鸡蛋加洋葱碎和盐打散。',
    'Put a frozen roti in a hot pan. When it softens, pour the egg into the middle. | 冷冻煎饼放进热锅，变软后把蛋液倒在中间。',
    'Fold the edges over to make a square; flip and cook 2 min each side until golden. | 四边折起成方形，翻面每面煎 2 分钟到金黄。',
  ],
  mee_goreng_mamak: [
    'Boil potato cubes until soft; fry tofu cubes until golden. | 马铃薯丁煮软，豆腐丁煎黄。',
    'Fry garlic and 2 tbsp chili paste. Add yellow mee. | 爆香蒜和 2 汤匙辣椒酱，放黄面。',
    'Add 1 tbsp kicap manis, 2 tbsp tomato sauce and a splash of water; toss. Mash in the potato. | 加 1 汤匙甜酱油、2 汤匙番茄酱和一点水翻炒，把马铃薯压碎拌进去。',
    'Push aside, scramble an egg. Add tofu, bean sprouts and choy sum; fry 1 min. Squeeze lime on top. | 推到一边炒散一个蛋，加豆腐、豆芽和菜心炒 1 分钟，挤上酸柑汁。',
  ],
  maggi_goreng: [
    'Cook 2 packs instant noodles 2 min; drain (keep the seasoning). | 2 包快熟面煮 2 分钟，沥干（调味包留着）。',
    'Fry garlic, onion and 1 tbsp chili paste. Scramble 1–2 eggs. | 爆香蒜、洋葱和 1 汤匙辣椒酱，炒散 1–2 个蛋。',
    'Add the noodles, half the seasoning, 1 tbsp kicap manis and choy sum. Fry on high 2 min. | 放面、半包调味粉、1 汤匙甜酱油和菜心，大火炒 2 分钟。',
  ],
  maggi_soup: [
    'Boil 2 cups water; add the noodles and seasoning. | 2 杯水煮滚，放面和调味包。',
    'After 1 min, add choy sum and crack in an egg. Don’t stir. | 1 分钟后放菜心，打入一个蛋，别搅。',
    'Cook 1–2 min more until the egg is just set. | 再煮 1–2 分钟到蛋刚熟。',
  ],
  nasi_goreng_pattaya: [
    'Fry garlic and onion; add diced chicken and cook. Add rice, 2 tbsp tomato sauce, 1 tbsp chili sauce and salt; fry well. Set aside. | 爆香蒜和洋葱，放鸡丁炒熟。加饭、2 汤匙番茄酱、1 汤匙辣椒酱和盐炒匀，盛起。',
    'Beat 2 eggs. Pour into a hot oiled pan and swirl into a thin omelette. | 2 个鸡蛋打散，倒进抹油的热锅，转一转煎成薄蛋皮。',
    'When almost set, put the rice in the middle and fold the sides over. | 蛋快凝固时把饭放中间，四边折起包好。',
    'Turn onto a plate, seam down. Top with tomato and chili sauce. | 倒扣在盘上，挤上番茄酱和辣椒酱。',
  ],
  murtabak: [
    'Fry onion and minced meat with 1 tbsp curry powder and salt until dry. Cool a little, then mix with 2 eggs. | 洋葱和肉碎加 1 汤匙咖喱粉和盐炒干，稍凉后拌入 2 个鸡蛋。',
    'Thaw a frozen roti until soft; stretch it thin on an oiled plate. | 冷冻煎饼放软，在抹油的盘上拉薄。',
    'Spread the filling in the middle and fold into a square parcel. | 馅料铺中间，折成方包。',
    'Pan-fry with a little oil on medium 3 min each side until golden and the egg is cooked. | 少许油中火每面煎 3 分钟，到金黄、蛋熟。',
  ],
  roti_bakar: [
    'Toast 2 slices of bread until crisp (in a dry pan, 1–2 min each side). | 2 片面包烘脆（干锅每面 1–2 分钟）。',
    'Spread kaya on one slice and lay thin slices of cold butter on top. | 一片抹咖椰，放上几片冷牛油。',
    'Close the sandwich, cut in half. | 合起来对半切。',
  ],
  half_boiled_eggs: [
    'Take eggs out of the fridge. Boil water, turn off the heat. | 鸡蛋从冰箱拿出。水煮滚后熄火。',
    'Put the eggs in, cover and leave 7 min. | 放入鸡蛋，盖上焖 7 分钟。',
    'Crack into a bowl. Add soy sauce and white pepper. | 打进碗里，加酱油和白胡椒粉。',
  ],
  teh_tarik: [
    'Brew 2 tea bags (or 2 tbsp tea leaves) in 2 cups boiling water 5 min. Strain. | 2 包茶包（或 2 汤匙茶叶）加 2 杯滚水泡 5 分钟，滤掉。',
    'Stir in 3 tbsp condensed milk and 2 tbsp evaporated milk. | 拌入 3 汤匙炼奶和 2 汤匙淡奶。',
    'Pour from one cup to another from high up a few times until frothy. | 两个杯子来回从高处倒几次，倒出泡沫。',
  ],

  // ───── Nyonya ─────
  ayam_pongteh: [
    'Soak shiitake 20 min (or microwave in hot water 1 min). Pound 8 shallots and 4 garlic. | 香菇泡 20 分钟（或加热水微波 1 分钟）。8 颗红葱头和 4 瓣蒜舂碎。',
    'Fry the shallot paste until golden; add 2 tbsp taucu and fry 2 min. | 红葱头碎炒到金黄，加 2 汤匙豆酱炒 2 分钟。',
    'Add chicken, mushrooms, 1 tbsp dark soy and palm sugar; stir. Add 2 cups water. | 放鸡块、香菇、1 汤匙老抽和椰糖拌匀，加 2 杯水。',
    'Simmer covered 20 min. Add potato chunks; cook 20 min more until soft. | 盖锅煮 20 分钟，加马铃薯块再煮 20 分钟到软。',
  ],
  babi_pongteh: [
    'Soak shiitake. Blanch pork belly chunks 3 min; rinse. Pound 8 shallots and 4 garlic. | 香菇泡软。五花肉块汆烫 3 分钟洗净。8 颗红葱头和 4 瓣蒜舂碎。',
    'Fry the shallot paste until golden; add 2 tbsp taucu. Add the pork and fry 5 min. | 红葱头碎炒到金黄，加 2 汤匙豆酱，放五花肉炒 5 分钟。',
    'Add mushrooms, dark soy, a little sugar and 3 cups water. Simmer covered 40 min. | 加香菇、老抽、少许糖和 3 杯水，盖锅焖 40 分钟。',
    'Add potato; cook 20 min more until the pork is tender. | 加马铃薯再煮 20 分钟，到肉软烂。',
  ],
  asam_laksa: [
    'Boil 2 mackerel (or ikan kembung) in 6 cups water 10 min. Take out, flake the meat, keep the stock. | 2 条鲭鱼（或甘望鱼）加 6 杯水煮 10 分钟，捞起拆肉，留汤。',
    'Blend dried chilies, shallots, lemongrass, galangal and belacan. Add to the stock with tamarind water and the fish meat. | 干辣椒、红葱头、香茅、南姜和峇拉煎打碎，和亚参水、鱼肉一起放进鱼汤。',
    'Simmer 30 min; season with sugar and salt. Sour, spicy and fishy is right. | 煮 30 分钟，加糖和盐。酸、辣、鱼味浓就对了。',
    'Pour over cooked bihun (or thick laksa noodles). Top with cucumber, onion and pineapple if you have it. | 淋在煮好的米粉（或粗叻沙面）上，放黄瓜丝、洋葱，有黄梨更好。',
  ],
  laksa_lemak: [
    'Fry 3 tbsp chili paste with bruised lemongrass, 2 tbsp curry powder and a spoon of pounded dried shrimp until oily. | 3 汤匙辣椒酱加拍扁的香茅、2 汤匙咖喱粉和一匙舂碎的虾米，炒到出油。',
    'Add 3 cups water; boil. Poach sliced chicken and prawns in it until cooked; take out. | 加 3 杯水煮滚，放鸡肉片和虾煮熟后捞起。',
    'Add 1½ cups santan and tau pok; simmer 5 min. Season with salt and sugar. | 加 1.5 杯椰浆和豆卜，煮 5 分钟，加盐和糖。',
    'Blanch noodles and bean sprouts into bowls. Pour over the soup, top with chicken and prawns. | 面和豆芽烫熟放碗里，淋汤，放上鸡肉和虾。',
  ],
  kari_kapitan: [
    'Blend dried chilies, shallots, garlic, lemongrass, galangal, turmeric and a little belacan. | 干辣椒、红葱头、蒜、香茅、南姜、黄姜和少许峇拉煎打碎。',
    'Fry the paste 10 min until fragrant and the oil separates. | 炒 10 分钟到香、出油。',
    'Add chicken and stir to coat. Add 1½ cups santan, torn lime leaves, salt and sugar. | 放鸡块拌匀，加 1.5 杯椰浆、撕碎的柑叶、盐和糖。',
    'Simmer uncovered 25 min until thick. Squeeze in lime juice before serving. | 开盖煮 25 分钟到浓稠，上桌前挤酸柑汁。',
  ],
  chap_chye: [
    'Soak shiitake, glass noodles and fucuk separately until soft. Cut everything into pieces. | 香菇、冬粉和腐竹分开泡软，全部切段。',
    'Fry garlic and pounded dried shrimp; add 1 tbsp taucu. | 爆香蒜和舂碎的虾米，加 1 汤匙豆酱。',
    'Add mushrooms and carrot, then cabbage and 1 cup water (mushroom water is good). Cook 10 min. | 放香菇和红萝卜，再放包菜和 1 杯水（泡香菇的水更好），煮 10 分钟。',
    'Add fucuk and glass noodles; cook until they soak up the sauce. | 加腐竹和冬粉，煮到吸满汤汁。',
  ],
  otak_otak: [
    'Blend dried chilies, shallots, lemongrass and turmeric. | 干辣椒、红葱头、香茅和黄姜打碎。',
    'Mash or blend 300 g fish fillet; mix with the paste, 1 egg, ½ cup santan, shredded lime leaves, sugar and salt. | 300 克鱼肉压碎或打碎，加辣椒酱、1 个鸡蛋、半杯椰浆、柑叶丝、糖和盐拌匀。',
    'Spoon into a microwave-safe bowl (or wrap in foil parcels). | 舀进可微波的碗（或用锡纸包成小包）。',
    'Microwave covered on medium-high 5–6 min until set in the middle, or pan-fry the foil parcels covered 6 min each side. | 盖好用中高火微波 5–6 分钟到中间凝固，或锡纸包放平底锅盖锅每面煎 6 分钟。',
  ],
  inche_kabin: [
    'Marinate chicken wings with 2 tbsp curry powder, 4 tbsp santan, soy sauce and salt 1 hour. | 鸡翅加 2 汤匙咖喱粉、4 汤匙椰浆、酱油和盐腌 1 小时。',
    'Toss in corn flour. | 裹上生粉。',
    'Deep-fry on medium 10–12 min until golden and cooked through. | 中火炸 10–12 分钟到金黄熟透。',
    'Dip: Worcestershire sauce with a little lime and sliced chili. | 蘸酱：喼汁加少许酸柑汁和辣椒片。',
  ],

  // ───── Western ─────
  chicken_chop: [
    'Flatten boneless chicken thighs. Season with salt, pepper and garlic; dust with flour. | 去骨鸡腿拍平，加盐、胡椒和蒜调味，拍一层面粉。',
    'Pan-fry skin side down on medium 6 min until crisp, flip, 5 min more. | 鸡皮朝下中火煎 6 分钟到酥脆，翻面再煎 5 分钟。',
    'Sauce: in the same pan, butter, chopped onion, 1 tsp crushed black pepper, 1 tbsp oyster sauce, ½ cup water; simmer, thicken with a little flour. | 酱汁：同一锅放牛油、洋葱碎、1 茶匙黑胡椒碎、1 汤匙蚝油和半杯水，煮滚后用少许面粉勾芡。',
    'Sides: fries or microwaved potato wedges, and coleslaw (shredded cabbage + mayonnaise). | 配菜：薯条或微波马铃薯块，加包菜沙拉（包菜丝拌美乃滋）。',
  ],
  bolognese: [
    'Boil pasta in salted water as the packet says; keep a cup of the water. | 意大利面加盐水按包装时间煮，留一杯面水。',
    'Fry chopped onion and garlic; add minced meat and brown it. | 爆香洋葱碎和蒜，放肉碎炒到变色。',
    'Add chopped tomato and 1 cup pasta sauce (or 4 tbsp tomato sauce + water). Simmer 15 min; season. | 加番茄碎和 1 杯意面酱（或 4 汤匙番茄酱加水），煮 15 分钟，调味。',
    'Toss with the pasta, loosen with pasta water. Top with cheese. | 和面拌匀，用面水调稀，撒芝士。',
  ],
  aglio_olio: [
    'Boil pasta in well-salted water; keep a cup of the water. | 意大利面用咸水煮，留一杯面水。',
    'Gently fry 6 sliced garlic and bird’s eye chili in 4 tbsp olive oil (or butter + oil) until just golden. | 6 瓣蒜片和指天椒用 4 汤匙橄榄油（或牛油加油）小火煎到微黄。',
    'Add prawns; cook 2 min until pink. | 放虾煮 2 分钟到变红。',
    'Add pasta and a splash of pasta water; toss until glossy. Salt and pepper. | 放面和一点面水，拌到油亮，加盐和胡椒。',
  ],
  carbonara: [
    'Boil pasta. Fry garlic, sliced chicken and mushrooms in butter until cooked. | 煮意大利面。牛油炒蒜、鸡肉片和蘑菇到熟。',
    'Add 1 cup evaporated milk and a handful of cheese; simmer 2 min until creamy. | 加 1 杯淡奶和一把芝士，煮 2 分钟到浓滑。',
    'Off the heat, toss in the pasta and 1 beaten egg yolk quickly so it turns silky, not scrambled. | 熄火后放面，快速拌入 1 个打散的蛋黄，酱才会滑，不会变炒蛋。',
    'Season with salt and lots of black pepper. | 加盐和大量黑胡椒。',
  ],
  fish_and_chips: [
    'Cut potatoes into chips; microwave covered 4 min, then fry in hot oil until golden. | 马铃薯切条，盖着微波 4 分钟，再下热油炸到金黄。',
    'Batter: ½ cup flour, 1 egg, ½ cup cold water, salt. Dip fish fillets in. | 面糊：半杯面粉、1 个鸡蛋、半杯冰水和盐，鱼片沾满面糊。',
    'Fry the fish in hot oil 3–4 min each side until crisp. | 鱼片下热油每面炸 3–4 分钟到酥脆。',
    'Tartar sauce: mayonnaise with chopped onion and lime juice. | 塔塔酱：美乃滋加洋葱碎和酸柑汁。',
  ],
  mushroom_soup: [
    'Fry chopped onion and garlic in butter until soft. Add sliced mushrooms; cook 5 min. | 牛油炒软洋葱碎和蒜，放蘑菇片炒 5 分钟。',
    'Stir in 2 tbsp flour, then slowly add 2 cups water and 1 cup milk. | 拌入 2 汤匙面粉，再慢慢加 2 杯水和 1 杯牛奶。',
    'Simmer 10 min. Blend half for a thicker soup. Season with salt and pepper. | 煮 10 分钟，打碎一半会更浓，加盐和胡椒。',
    'Serve with toasted bread. | 配烤面包。',
  ],
  ramly_burger: [
    'Shape minced meat into thin patties; season with salt, pepper and a little soy sauce. | 肉碎压成薄饼，加盐、胡椒和少许酱油。',
    'Fry the patties 3 min each side. Push aside. | 肉饼每面煎 3 分钟，推到一边。',
    'Pour a beaten egg into the pan, put a patty in the middle and wrap the egg around it. | 倒入打散的蛋，肉饼放中间，用蛋皮包起来。',
    'Toast the buns; fill with the patty, shredded cabbage, chili sauce and mayonnaise. | 面包烘一下，夹入肉饼、包菜丝、辣椒酱和美乃滋。',
  ],
  baked_rice: [
    'Fry onion, diced chicken and mushrooms in butter until cooked. Add 1 tbsp flour, then ¾ cup milk; stir until thick. Season. | 牛油炒洋葱、鸡丁和蘑菇到熟，加 1 汤匙面粉，再加 3/4 杯牛奶搅到浓稠，调味。',
    'Put rice in a microwave-safe dish; pour the creamy chicken over. | 饭放进可微波的盘子，淋上奶油鸡肉。',
    'Cover with lots of cheese. | 铺满芝士。',
    'No oven: microwave 2 min until the cheese melts, or cover in a non-stick pan on low 5 min. | 没有烤箱：微波 2 分钟到芝士融化，或放不粘锅盖锅小火 5 分钟。',
  ],
  lamb_chop: [
    'Rub lamb chops with salt, crushed black pepper and garlic; rest 20 min. | 羊扒抹盐、黑胡椒碎和蒜，腌 20 分钟。',
    'Pan-fry on high 3–4 min each side (pink inside) or longer if you like it well done. Rest 5 min. | 大火每面煎 3–4 分钟（里面粉红），喜欢全熟就久一点，静置 5 分钟。',
    'Black pepper sauce: butter, onion, black pepper, oyster sauce, water; thicken with a little flour. | 黑椒酱：牛油、洋葱、黑胡椒、蚝油和水，用少许面粉勾芡。',
    'Serve with potato wedges. | 配马铃薯块。',
  ],
  mac_cheese: [
    'Boil macaroni until just cooked; drain. | 通心粉煮到刚熟，沥干。',
    'Melt 2 tbsp butter, stir in 2 tbsp flour 1 min, then slowly whisk in 1½ cups milk until thick. | 2 汤匙牛油融化，拌入 2 汤匙面粉炒 1 分钟，慢慢加 1.5 杯牛奶搅到浓稠。',
    'Off the heat, stir in a big handful of cheese until melted. Salt and pepper. | 熄火，拌入一大把芝士到融化，加盐和胡椒。',
    'Mix with the macaroni. Optional: top with more cheese and microwave 1 min. | 和通心粉拌匀。也可以再铺芝士微波 1 分钟。',
  ],
  chicken_salad: [
    'Season chicken breast with salt, pepper and a little oil. | 鸡胸肉加盐、胡椒和少许油调味。',
    'Pan-fry on medium 5–6 min each side until cooked. Rest, then slice. | 中火每面煎 5–6 分钟到熟，静置后切片。',
    'Toss lettuce, cucumber and tomato with mayonnaise (thinned with a little lime juice). | 生菜、黄瓜和番茄拌美乃滋（加少许酸柑汁调稀）。',
    'Top with the chicken. | 放上鸡肉。',
  ],
  french_toast: [
    'Beat 2 eggs with ¼ cup milk and a pinch of sugar. | 2 个鸡蛋加 1/4 杯牛奶和少许糖打散。',
    'Dip bread slices in, both sides. | 面包两面沾满蛋液。',
    'Fry in butter on medium 2 min each side until golden. Serve with honey or kaya. | 牛油中火每面煎 2 分钟到金黄，配蜂蜜或咖椰。',
  ],
  egg_sandwich: [
    'Boil 3 eggs 10 min; cool in cold water, peel. | 3 个鸡蛋煮 10 分钟，泡冷水后剥壳。',
    'Mash with 2 tbsp mayonnaise, salt and pepper. | 压碎，加 2 汤匙美乃滋、盐和胡椒拌匀。',
    'Spread on bread with lettuce and cucumber slices. | 抹在面包上，夹生菜和黄瓜片。',
  ],
  pancakes: [
    'Mix 1 cup flour, 1 tsp baking powder, 1 tbsp sugar and a pinch of salt. | 1 杯面粉、1 茶匙泡打粉、1 汤匙糖和少许盐拌匀。',
    'Whisk in 1 egg, ¾ cup milk and 1 tbsp melted butter until just smooth (a few lumps are fine). | 加 1 个鸡蛋、3/4 杯牛奶和 1 汤匙融化牛油，拌到刚好顺滑（有点小粒没关系）。',
    'Pour ladles onto a buttered pan on medium-low. Flip when bubbles pop on top. | 中小火抹牛油，舀一勺面糊下锅，表面冒泡破掉就翻面。',
  ],
  oat_porridge: [
    'Put ½ cup oats and 1 cup milk in a microwave-safe bowl. | 半杯燕麦加 1 杯牛奶放进可微波的碗。',
    'Microwave 2 min, stir, then 30 seconds more. | 微波 2 分钟，搅一搅，再 30 秒。',
    'Top with sliced banana and a little honey. | 放香蕉片和少许蜂蜜。',
  ],
  sausage_egg: [
    'Pan-fry sausages on medium 6–8 min, turning, until browned. | 香肠中火煎 6–8 分钟，翻面煎到焦黄。',
    'Fry eggs in the same pan. | 同一锅煎蛋。',
    'Serve with toast. | 配烤面包。',
  ],

  // ───── Kuih & sweets ─────
  pisang_goreng: [
    'Batter: ½ cup flour, 2 tbsp rice flour (optional), pinch of salt and turmeric, about ½ cup cold water, smooth and thick. | 面糊：半杯面粉、2 汤匙粘米粉（可省）、少许盐和黄姜粉，加约半杯冰水，调到浓稠顺滑。',
    'Peel ripe bananas (pisang raja or any) and halve lengthwise. | 熟香蕉去皮，对半切开。',
    'Dip in batter and fry in hot oil until deep golden, about 3 min. Drain. | 沾面糊下热油炸到金黄，约 3 分钟，沥油。',
  ],
  kuih_keria: [
    'Steam or microwave sweet potatoes until soft (covered, 6–8 min). Mash with flour (about 1 part flour to 3 parts potato) into a soft dough. | 番薯蒸或微波到软（盖着 6–8 分钟），加面粉（约 1 份面粉 3 份番薯）揉成软面团。',
    'Shape into small doughnut rings. | 搓成小圈圈。',
    'Fry in medium-hot oil until golden. Drain. | 中热油炸到金黄，沥油。',
    'Melt palm sugar with 2 tbsp water until thick and bubbling; toss the doughnuts in it until coated and it sets. | 椰糖加 2 汤匙水煮到浓稠起泡，放入甜甜圈翻拌，裹上糖到凝固。',
  ],
  cucur_udang: [
    'Mix 1 cup flour, ½ tsp baking powder, salt, pepper and about ¾ cup water into a thick batter. | 1 杯面粉、半茶匙泡打粉、盐、胡椒和约 3/4 杯水调成浓面糊。',
    'Stir in bean sprouts, spring onion and chopped prawns. | 拌入豆芽、青葱和虾碎。',
    'Drop spoonfuls into hot oil; fry until golden and crisp. Serve with chili sauce. | 一匙一匙放进热油炸到金黄酥脆，配辣椒酱。',
  ],
  bubur_cha_cha: [
    'Cut sweet potato (and yam if you have it) into cubes. Steam or microwave until just soft. | 番薯（有芋头更好）切丁，蒸或微波到刚软。',
    'Boil 2 tbsp sago in water until clear; rinse. | 2 汤匙西米下水煮到透明，过冷水。',
    'Boil 2 cups water with pandan and 3 tbsp sugar. Add 1 cup santan and a pinch of salt; heat without boiling hard. | 2 杯水加香兰叶和 3 汤匙糖煮滚，加 1 杯椰浆和少许盐，热了就好，别大滚。',
    'Add the sweet potato and sago. Serve warm or cold. | 放番薯和西米，热吃冷吃都可以。',
  ],
  sago_gula_melaka: [
    'Boil lots of water. Add ½ cup sago and cook, stirring, about 10 min until only a tiny white dot is left. | 一大锅水煮滚，放半杯西米边煮边搅约 10 分钟，到只剩一点白心。',
    'Drain, rinse in cold water, and chill in small cups. | 沥干冲冷水，装小杯冷藏。',
    'Melt palm sugar with a little water and pandan into syrup. Warm santan with a pinch of salt. | 椰糖加少许水和香兰叶煮成糖浆。椰浆加少许盐加热。',
    'Pour santan and palm sugar syrup over the sago. | 西米淋上椰浆和椰糖浆。',
  ],
  pengat_pisang: [
    'Melt palm sugar with 1 cup water and a knotted pandan leaf. | 椰糖加 1 杯水和打结的香兰叶煮融。',
    'Add sliced ripe bananas; simmer 3 min. | 放熟香蕉片煮 3 分钟。',
    'Add 1 cup santan and a pinch of salt; heat gently without boiling hard. | 加 1 杯椰浆和少许盐，小火加热，别大滚。',
  ],
  onde_onde: [
    'Mix 1 cup glutinous rice flour with about ½ cup pandan juice (blend pandan leaves with water, strain) into a soft dough. | 1 杯糯米粉加约半杯香兰汁（香兰叶加水打碎滤渣）揉成软面团。',
    'Wrap small cubes of palm sugar in little balls of dough; seal well. | 小块椰糖包进小面团，封紧。',
    'Boil in water; when they float, cook 1 min more. | 下滚水煮，浮起后再煮 1 分钟。',
    'Roll in grated coconut mixed with a pinch of salt (steam the coconut 5 min first so it keeps). | 滚上加了少许盐的椰丝（椰丝先蒸 5 分钟比较耐放）。',
  ],
  red_bean_soup: [
    'Soak 1 cup red beans 4 hours (or overnight). | 1 杯红豆泡 4 小时（或隔夜）。',
    'Boil with 6 cups water and a knotted pandan leaf; simmer 1 hour until the beans burst. | 加 6 杯水和打结的香兰叶，小火煮 1 小时到豆子开花。',
    'Add sugar to taste (rock sugar is nice); cook 10 min more. | 加糖调味（冰糖更好），再煮 10 分钟。',
  ],
  mung_bean_soup: [
    'Rinse 1 cup mung beans; soak 1 hour. | 1 杯绿豆洗净，泡 1 小时。',
    'Boil with 5 cups water and pandan; simmer 40 min until soft. | 加 5 杯水和香兰叶，小火煮 40 分钟到软。',
    'Add palm sugar, then 1 cup santan and a pinch of salt. Heat without boiling hard. | 加椰糖，再加 1 杯椰浆和少许盐，热了就好，别大滚。',
  ],
  sweet_potato_soup: [
    'Peel and cube 2 sweet potatoes. Slice a thumb of ginger and smash it. | 2 个番薯去皮切块。一小块姜切片拍扁。',
    'Boil 4 cups water with the ginger and pandan; add sweet potato. | 4 杯水加姜和香兰叶煮滚，放番薯。',
    'Simmer 15 min until soft. Add palm sugar (or brown sugar) to taste. | 煮 15 分钟到软，加椰糖（或红糖）调味。',
  ],
  apam_balik: [
    'Batter: 1 cup flour, 1 egg, 1 tbsp sugar, ½ tsp baking soda, ¾ cup water. Rest 30 min. | 面糊：1 杯面粉、1 个鸡蛋、1 汤匙糖、半茶匙苏打粉、3/4 杯水，静置 30 分钟。',
    'Mix crushed roasted peanuts with sugar. | 烤花生碎拌糖。',
    'Pour batter into a lightly oiled pan on low, swirl, cover. Cook until bubbly and set on top. | 小火锅里抹少许油，倒面糊转匀，盖锅煎到表面起泡凝固。',
    'Add a knob of butter, peanuts and corn on top; fold in half. | 放一小块牛油、花生糖和玉米粒，对折。',
  ],
}
