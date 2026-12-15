/**
 * How to cook the Malaysian Chinese home dishes (家常菜): short steps in English and Chinese, for
 * the recipe view and cook mode. Written for 2 people. Each step is "English | 中文".
 */
import { MORE_STEPS } from './stepsMore'

const STEPS: Record<string, string[]> = {
  ...MORE_STEPS,
  chicken_rice: [
    'Rub the chicken with salt. Boil a pot of water with ginger and spring onion, put the chicken in, cover and simmer on low for 30 min. | 鸡抹盐。锅里放水、姜和青葱煮滚，放入鸡，盖上用小火煮 30 分钟。',
    'Lift the chicken into ice water for 5 min so the skin turns smooth, then rub with sesame oil. | 捞起鸡泡冰水 5 分钟，让鸡皮滑嫩，再抹上麻油。',
    'Fry chopped garlic and ginger in a little oil, add washed rice and stir 2 min. | 少许油爆香蒜米和姜末，加入洗好的米炒 2 分钟。',
    'Cook the rice with the chicken stock instead of water, with a knotted pandan leaf. | 用煮鸡的汤代替水煮饭，放一片打结的班兰叶。',
    'Chili sauce: blend chili, garlic, ginger, lime juice, a little stock, salt and sugar. Serve with cucumber and soy sauce. | 辣椒酱：辣椒、蒜、姜、酸柑汁、少许鸡汤、盐和糖打碎。配黄瓜和酱油上桌。',
  ],
  char_kuey_teow: [
    'Loosen the kuey teow with your hands. Slice the lap cheong; peel the prawns. | 粿条用手抓松。腊肠切片，虾去壳。',
    'Very hot wok: fry garlic, lap cheong and prawns for 1 min. | 大火热锅，炒香蒜米、腊肠和虾 1 分钟。',
    'Add kuey teow, chili paste, soy sauce and a little dark soy. Toss on high heat. | 加入粿条、辣椒糊、酱油和少许老抽，大火翻炒。',
    'Push aside, crack in the egg, scramble, then mix in. Add bean sprouts, toss 30 s and serve. | 推到一边打入鸡蛋炒散再拌匀。放豆芽炒 30 秒即可。',
  ],
  wantan_mee: [
    'Sauce in each plate: 1 tbsp oyster sauce, 1 tsp dark soy, 1 tsp sesame oil, a little oil. | 每个盘子放酱汁：1 汤匙蚝油、1 茶匙老抽、1 茶匙麻油、少许油。',
    'Blanch the noodles 30 s, rinse in cold water, blanch again 10 s. | 面条烫 30 秒，过冷水，再烫 10 秒。',
    'Toss the noodles in the sauce. Blanch the choy sum. | 面条拌匀酱汁。菜心烫熟。',
    'Top with sliced char siu and choy sum. | 铺上叉烧片和菜心。',
  ],
  kolo_mee: [
    'Fry sliced shallots in oil until golden. Keep the shallot oil. | 红葱头切片用油炸至金黄，留下葱油。',
    'Fry the minced meat with a little soy sauce until cooked. | 肉碎加少许酱油炒熟。',
    'Blanch the noodles and choy sum. | 烫熟面条和菜心。',
    'Toss noodles with shallot oil, soy sauce and a pinch of salt; top with meat, fried shallots and spring onion. | 面条拌葱油、酱油和少许盐，铺上肉碎、葱酥和青葱。',
  ],
  hokkien_mee: [
    'Fry garlic, then sliced pork until browned. Add prawns. | 爆香蒜米，加猪肉片炒至变色，再加虾。',
    'Add a cup of water, 2 tbsp dark soy, 1 tbsp soy sauce; bring to the boil. | 加一杯水、2 汤匙老抽、1 汤匙酱油煮滚。',
    'Add the noodles and cabbage, cover 2 min, then toss until the sauce is thick and glossy. | 放入面和包菜，盖 2 分钟，再翻炒到酱汁浓稠油亮。',
  ],
  bak_kut_teh: [
    'Blanch the pork in boiling water 3 min, rinse. | 猪肉滚水烫 3 分钟，洗净。',
    'Boil 1.5 L water with the herb pack and 2 whole garlic bulbs for 15 min. | 1.5 升水加肉骨茶包和两整颗蒜头煮 15 分钟。',
    'Add pork, soaked mushrooms, soy sauce and dark soy. Simmer covered 1 hour. | 放入猪肉、泡软的香菇、酱油和老抽，盖上小火煮 1 小时。',
    'Add tofu puffs for the last 10 min. Salt to taste. Serve with rice and chopped chili in soy sauce. | 最后 10 分钟放豆卜，加盐调味。配白饭和辣椒酱油。',
  ],
  steamed_fish: [
    'Score the fish, lay on ginger slices on a plate. | 鱼身划几刀，放在铺了姜片的盘子上。',
    'Steam on high: about 8–10 min for a 500 g fish. Pour away the water on the plate. | 大火蒸，500 克的鱼约 8–10 分钟。倒掉盘里的水。',
    'Top with shredded spring onion and ginger, pour over 2 tbsp very hot oil. | 铺上葱丝姜丝，淋上 2 汤匙滚油。',
    'Pour soy sauce mixed with a little sugar, hot water and sesame oil around. Add coriander. | 酱油加少许糖、热水和麻油淋在周围，放上芫荽。',
  ],
  sweet_sour_chicken: [
    'Cut chicken into pieces; coat with egg, then corn flour. | 鸡肉切块，裹蛋液再沾生粉。',
    'Deep fry until golden and crisp. | 炸到金黄酥脆。',
    'Fry onion and bell pepper 1 min. Add 3 tbsp tomato sauce, 1 tbsp vinegar, 1 tbsp sugar, a little water. | 炒洋葱和灯笼椒 1 分钟，加 3 汤匙番茄酱、1 汤匙醋、1 汤匙糖和少许水。',
    'Thicken with corn flour water, toss the chicken in and serve at once. | 用生粉水勾芡，放入鸡块拌匀马上上桌。',
  ],
  sweet_sour_pork: [
    'Cut pork into pieces; coat with egg, then corn flour. | 猪肉切块，裹蛋液再沾生粉。',
    'Deep fry until golden; fry again 1 min for extra crisp. | 炸到金黄，再回锅炸 1 分钟更脆。',
    'Fry onion and bell pepper. Add 3 tbsp tomato sauce, 1 tbsp vinegar, 1 tbsp sugar and a little water. | 炒洋葱和灯笼椒，加 3 汤匙番茄酱、1 汤匙醋、1 汤匙糖和少许水。',
    'Thicken with corn flour water and toss the pork in. | 生粉水勾芡，放入猪肉拌匀。',
  ],
  kung_pao_chicken: [
    'Dice chicken; marinate with soy sauce and corn flour 10 min. | 鸡肉切丁，用酱油和生粉腌 10 分钟。',
    'Sauce: 1 tbsp soy sauce, 1 tsp dark soy, 1 tbsp vinegar, 1 tbsp sugar, corn flour, water. | 酱汁：1 汤匙酱油、1 茶匙老抽、1 汤匙醋、1 汤匙糖、生粉和水。',
    'Fry dried chilies on low until fragrant, add garlic and ginger, then chicken on high. | 小火炒香干辣椒，加蒜姜，再转大火炒鸡丁。',
    'Pour in the sauce, add peanuts and spring onion, toss until glossy. | 倒入酱汁，加花生和青葱，炒到油亮。',
  ],
  ginger_onion_chicken: [
    'Marinate chicken with oyster sauce, soy sauce, sesame oil and corn flour 15 min. | 鸡肉用蚝油、酱油、麻油和生粉腌 15 分钟。',
    'Fry lots of ginger slices until golden. | 多放姜片炒至金黄。',
    'Add the chicken, fry until browned, add a splash of water, cover 8 min. | 放鸡肉炒至变色，加少许水，盖上焖 8 分钟。',
    'Add spring onion in long pieces, toss 30 s. | 放入切段的青葱，炒 30 秒。',
  ],
  sesame_oil_chicken: [
    'Fry plenty of ginger slices in sesame oil on low until dry and fragrant. | 麻油小火煸香大量姜片。',
    'Add chicken, fry until browned. | 放入鸡肉炒至变色。',
    'Add hua tiao wine, soy sauce and half a cup of water. Cover and cook 20 min. | 加花雕酒、酱油和半杯水，盖上煮 20 分钟。',
  ],
  mushroom_chicken: [
    'Soak the mushrooms; keep the water. Marinate chicken with oyster sauce and dark soy. | 香菇泡软，留下泡香菇的水。鸡肉用蚝油和老抽腌。',
    'Fry ginger and garlic, add chicken and fry until browned. | 爆香姜蒜，放鸡肉炒至变色。',
    'Add mushrooms and the soaking water. Cover and braise 25 min until the sauce is thick. | 加香菇和香菇水，盖上焖 25 分钟到汁浓。',
  ],
  claypot_chicken_rice: [
    'Marinate chicken with oyster sauce, dark soy, ginger and sesame oil. Soak mushrooms; slice lap cheong. | 鸡肉用蚝油、老抽、姜和麻油腌。香菇泡软，腊肠切片。',
    'Cook the rice in the pot (or rice cooker) until the water is almost gone. | 用砂锅（或电饭锅）煮饭到水快干。',
    'Lay chicken, mushrooms, lap cheong and salted fish on top. Cover, low heat 15 min. | 铺上鸡肉、香菇、腊肠和咸鱼，盖上小火焖 15 分钟。',
    'Drizzle dark soy and sesame oil, add spring onion, mix and serve. | 淋老抽和麻油，撒青葱，拌匀上桌。',
  ],
  butter_prawn: [
    'Fry the prawns until just pink; set aside. | 虾炸或煎到刚变红，盛起。',
    'Melt butter, fry curry leaves and cili padi. | 牛油溶化，炒香咖喱叶和指天椒。',
    'Add evaporated milk and a pinch of salt and sugar; drizzle in beaten egg while stirring to make floss. | 加淡奶、少许盐和糖，边搅边淋入蛋液成蛋丝。',
    'Toss the prawns in and serve. | 放回虾拌匀即可。',
  ],
  salted_egg_chicken: [
    'Coat chicken pieces in egg and corn flour; deep fry until crisp. | 鸡块裹蛋液和生粉，炸到酥脆。',
    'Steam the salted egg yolks 10 min and mash. | 咸蛋黄蒸 10 分钟后压碎。',
    'Melt butter, fry curry leaves and cili padi, add yolk and stir until foamy. | 牛油溶化，炒香咖喱叶和指天椒，加蛋黄炒到起泡。',
    'Toss the chicken in. | 放入鸡块拌匀。',
  ],
  lor_bak: [
    'Boil the eggs 8 min and peel. Cut pork belly into chunks. | 鸡蛋煮 8 分钟剥壳。五花肉切块。',
    'Caramelise 1 tbsp sugar in a little oil, add the pork and garlic, fry until browned. | 少许油炒糖至焦糖色，放五花肉和蒜炒至上色。',
    'Add soy sauce, dark soy, star anise, cinnamon and water to cover. | 加酱油、老抽、八角、肉桂和盖过肉的水。',
    'Simmer covered 1 hour; add the eggs for the last 30 min. | 盖上小火炖 1 小时，最后 30 分钟放蛋。',
  ],
  mapo_tofu: [
    'Cube the tofu; soak in hot salted water 5 min so it holds together. | 豆腐切块，泡热盐水 5 分钟不易碎。',
    'Fry garlic and chili paste, add minced meat and fry until cooked. | 爆香蒜米和辣椒糊，加肉碎炒熟。',
    'Add half a cup of water and soy sauce, slide in the tofu and simmer 5 min. | 加半杯水和酱油，放入豆腐煮 5 分钟。',
    'Thicken with corn flour water, top with spring onion. | 生粉水勾芡，撒青葱。',
  ],
  braised_tofu: [
    'Pan fry the tofu cubes until golden; set aside. | 豆腐块煎到金黄，盛起。',
    'Fry garlic, minced meat, mushrooms and carrot. | 爆香蒜米，炒肉碎、蘑菇和红萝卜。',
    'Add oyster sauce and half a cup of water, add tofu back and simmer 5 min. | 加蚝油和半杯水，放回豆腐煮 5 分钟。',
    'Thicken with corn flour water; add spring onion. | 生粉水勾芡，撒青葱。',
  ],
  tomato_egg: [
    'Beat eggs with a pinch of salt; scramble softly and set aside. | 鸡蛋加少许盐打散，炒到半熟盛起。',
    'Fry tomato wedges until soft, add 1 tbsp tomato sauce, a little sugar and water. | 番茄块炒软，加 1 汤匙番茄酱、少许糖和水。',
    'Add the eggs back, stir gently, top with spring onion. | 放回鸡蛋轻轻拌匀，撒青葱。',
  ],
  steamed_egg: [
    'Beat 3 eggs with 1.5 times as much warm water and a pinch of salt. Strain. | 3 个鸡蛋加 1.5 倍温水和少许盐打散，过筛。',
    'Cover with a plate or foil; steam on low 12 min. | 盖上盘子或锡纸，小火蒸 12 分钟。',
    'Top with soy sauce, sesame oil and spring onion. | 淋酱油和麻油，撒青葱。',
  ],
  omelette: [
    'Beat eggs with spring onion, a dash of soy sauce and pepper. | 鸡蛋加青葱、少许酱油和胡椒粉打散。',
    'Pour into a hot oiled pan, let the edges crisp, flip once. | 倒入热油锅，边缘煎脆后翻面一次。',
  ],
  bitter_gourd_egg: [
    'Slice bitter gourd thinly, rub with salt 10 min, rinse (less bitter). | 苦瓜切薄片，用盐抓 10 分钟后冲洗（不那么苦）。',
    'Fry garlic and bitter gourd until soft. | 爆香蒜米，炒苦瓜到软。',
    'Pour in beaten egg, let it set, then toss. | 倒入蛋液，稍微凝固后炒散。',
  ],
  garlic_choy_sum: [
    'Fry plenty of chopped garlic until light golden. | 多放蒜米炒到微黄。',
    'Add choy sum (stems first), a splash of water, cover 1 min. | 放菜心（先放梗），加少许水，盖 1 分钟。',
    'Add oyster sauce, toss and serve. | 加蚝油炒匀即可。',
  ],
  oyster_kailan: [
    'Blanch kailan in salted water with a drop of oil, 1–2 min. Plate. | 芥兰用加了盐和油的水烫 1–2 分钟，上盘。',
    'Fry garlic, add oyster sauce, a little water and sugar; pour over. | 爆香蒜米，加蚝油、少许水和糖，淋在菜上。',
  ],
  oyster_lettuce: ['Blanch lettuce 20 s. Plate. | 生菜烫 20 秒，上盘。', 'Fry garlic, add oyster sauce and a little water; pour over. | 爆香蒜米，加蚝油和少许水，淋上。'],
  fried_cabbage: [
    'Fry garlic, dried shrimp and dried chili until fragrant. | 炒香蒜米、虾米和干辣椒。',
    'Add torn cabbage, high heat, a pinch of salt; toss until just soft. | 放手撕包菜，大火加少许盐，炒到刚软。',
  ],
  broccoli_prawn: [
    'Blanch broccoli 1 min. | 西兰花烫 1 分钟。',
    'Fry garlic and prawns until pink. | 爆香蒜米，炒虾到变红。',
    'Add broccoli, oyster sauce and a little water; thicken with corn flour water. | 加西兰花、蚝油和少许水，生粉水勾芡。',
  ],
  long_bean_mince: [
    'Cut long beans short. Fry garlic and dried shrimp. | 长豆切段。爆香蒜米和虾米。',
    'Add minced meat, fry until cooked. | 加肉碎炒熟。',
    'Add long beans and a splash of water, cover 3 min, season with soy sauce. | 加长豆和少许水，盖 3 分钟，用酱油调味。',
  ],
  taugeh_salted_fish: [
    'Fry small pieces of salted fish until crisp. | 咸鱼切小块炸脆。',
    'Add garlic and bean sprouts, high heat 1 min. | 加蒜米和豆芽，大火炒 1 分钟。',
    'Add spring onion and serve (no salt needed). | 加青葱即可（不用加盐）。',
  ],
  egg_fried_rice: [
    'Use cold, day-old rice if you can. | 最好用隔夜冷饭。',
    'Fry garlic, add beaten eggs and scramble. | 爆香蒜米，倒入蛋液炒散。',
    'Add rice, break it up, high heat; season with soy sauce and salt. | 放饭炒散，大火翻炒，加酱油和盐调味。',
    'Add spring onion, toss and serve. | 加青葱炒匀。',
  ],
  fish_porridge: [
    'Cook half a cup of rice in 1.5 L water until soft and broken, about 30 min. | 半杯米加 1.5 升水煮 30 分钟到米粒开花。',
    'Marinate fish slices with ginger, sesame oil and white pepper. | 鱼片用姜丝、麻油和白胡椒腌。',
    'Add fish to the boiling porridge, cook 2 min, salt to taste. Top with spring onion. | 鱼片放入滚粥煮 2 分钟，加盐调味，撒青葱。',
  ],
  minced_porridge: [
    'Cook half a cup of rice in 1.5 L water until soft, about 30 min. | 半杯米加 1.5 升水煮约 30 分钟到软。',
    'Season minced meat with soy sauce and pepper; drop in small balls and cook 5 min. | 肉碎加酱油和胡椒粉，捏小球放入煮 5 分钟。',
    'Crack in an egg and stir. Add ginger, spring onion and salt. | 打入鸡蛋搅匀，加姜丝、青葱和盐。',
  ],
  pan_mee: [
    'Dough: 2 cups flour, 1 egg, a pinch of salt, water; knead and rest 30 min. | 面团：2 杯面粉、1 个鸡蛋、少许盐和水揉匀，醒 30 分钟。',
    'Soup: boil anchovies 20 min; fry mushrooms and minced meat with soy sauce. | 汤：江鱼仔煮 20 分钟；蘑菇和肉碎加酱油炒熟。',
    'Pinch thin pieces of dough into the boiling soup, cook 3 min with the spinach. | 面团扯成薄片放入滚汤，和苋菜一起煮 3 分钟。',
    'Top with the meat, crispy anchovies and an egg. | 铺上肉碎、炸江鱼仔和一个鸡蛋。',
  ],
  curry_mee: [
    'Fry chili paste, curry powder and bruised lemongrass until fragrant. | 炒香辣椒糊、咖喱粉和拍扁的香茅。',
    'Add chicken and 1 L water, simmer 20 min. Add santan and tofu puffs, simmer 5 min. Salt to taste. | 加鸡肉和 1 升水煮 20 分钟，加椰浆和豆卜再煮 5 分钟，加盐调味。',
    'Blanch noodles, bee hoon and bean sprouts into bowls; pour the curry over. | 烫熟面、米粉和豆芽放进碗，淋上咖喱汤。',
  ],
  fish_ball_noodle: [
    'Fry garlic in oil until golden (garlic oil). | 用油炸蒜米至金黄（蒜油）。',
    'Boil water with a little salt, add fish balls and cook until they float. | 水加少许盐煮滚，放鱼丸煮到浮起。',
    'Add soaked bee hoon and choy sum 1 min. Top with garlic oil and spring onion. | 放泡软的米粉和菜心煮 1 分钟，淋蒜油撒青葱。',
  ],
  abc_soup: [
    'Blanch the chicken, rinse. | 鸡肉汆烫，洗净。',
    'Put chicken, potato, carrot, onion and corn in a pot with 1.5 L water. Simmer 45 min. | 鸡肉、马铃薯、红萝卜、洋葱和玉米放锅里加 1.5 升水，小火煮 45 分钟。',
    'Add tomatoes for the last 15 min. Salt to taste. | 最后 15 分钟放番茄，加盐调味。',
  ],
  chinese_bihun: [
    'Soak bee hoon until soft; soak and slice mushrooms. | 米粉泡软；香菇泡软切丝。',
    'Fry garlic, mushrooms, carrot and cabbage. | 爆香蒜米，炒香菇、红萝卜和包菜。',
    'Add bee hoon, soy sauce, dark soy and a little water; toss until dry. | 加米粉、酱油、老抽和少许水，炒到收干。',
    'Push aside, scramble the egg, mix in. | 推到一边炒蛋，再拌匀。',
  ],
  luncheon_egg: ['Slice luncheon meat and pan fry until crisp on both sides. | 午餐肉切片，两面煎脆。', 'Fry eggs in the same pan. | 用同一个锅煎蛋。'],
  soy_sauce_chicken: [
    'Fry ginger, garlic and star anise. | 爆香姜、蒜和八角。',
    'Add chicken, 3 tbsp soy sauce, 1 tbsp dark soy, 1 tbsp sugar and a cup of water. | 放鸡肉、3 汤匙酱油、1 汤匙老抽、1 汤匙糖和一杯水。',
    'Cover and simmer 25 min, turning once. Reduce the sauce, add spring onion. | 盖上小火煮 25 分钟，中途翻面。收汁后撒青葱。',
  ],
  steamed_chicken_mushroom: [
    'Soak and slice mushrooms. Mix chicken with mushrooms, ginger, oyster sauce, soy sauce, sesame oil and corn flour. | 香菇泡软切片。鸡肉加香菇、姜丝、蚝油、酱油、麻油和生粉拌匀。',
    'Spread on a plate and steam on high 20 min. | 铺平在盘上，大火蒸 20 分钟。',
  ],
  har_cheong_gai: [
    'Marinate wings with 1.5 tbsp prawn paste, 1 tbsp hua tiao, sesame oil and sugar for 2 hours (or overnight). | 鸡翅用 1.5 汤匙虾酱、1 汤匙花雕酒、麻油和糖腌 2 小时（或过夜）。',
    'Coat with corn flour and flour mixed half-half. | 沾上生粉和面粉各半的粉。',
    'Deep fry on medium 8 min until deep golden. | 中火炸 8 分钟至深金黄色。',
  ],
  black_bean_ribs: [
    'Cut pork ribs small; rinse well. | 排骨剁小块，洗净。',
    'Mix with rinsed black beans, chopped garlic, soy sauce, sugar, corn flour and a little oil. Rest 15 min. | 加洗过的豆豉、蒜米、酱油、糖、生粉和少许油拌匀，腌 15 分钟。',
    'Spread on a plate, top with chili, steam on high 20 min. | 铺平在盘上放辣椒，大火蒸 20 分钟。',
  ],
  salted_fish_patty: [
    'Mix minced meat with soy sauce, corn flour, a little water and pepper; stir one way until sticky. | 肉碎加酱油、生粉、少许水和胡椒粉，朝一个方向搅到起胶。',
    'Press flat on a plate; lay thin slices of salted fish on top. | 在盘上压平，铺上薄片咸鱼。',
    'Steam on high 15 min. Top with spring onion. | 大火蒸 15 分钟，撒青葱。',
  ],
  pork_trotter_vinegar: [
    'Blanch the pork; rinse. Boil and peel the eggs. | 猪肉汆烫洗净。鸡蛋煮熟剥壳。',
    'Fry lots of sliced ginger in a little oil (sesame oil if you have) until dry. | 少许油（有麻油更好）煸干大量姜片。',
    'Add pork, 1 cup black vinegar, 2 tbsp dark soy, 3 tbsp sugar and water to cover. | 加猪肉、1 杯黑醋、2 汤匙老抽、3 汤匙糖和盖过肉的水。',
    'Simmer covered 1.5 hours; add eggs for the last 30 min. | 盖上小火炖 1.5 小时，最后 30 分钟放蛋。',
  ],
  sweet_sour_fish: [
    'Coat fish pieces in corn flour; fry until crisp. | 鱼块沾生粉炸脆。',
    'Fry onion, tomato and bell pepper. Add 3 tbsp tomato sauce, 1 tbsp vinegar, 1 tbsp sugar and water. | 炒洋葱、番茄和灯笼椒，加 3 汤匙番茄酱、1 汤匙醋、1 汤匙糖和水。',
    'Thicken with corn flour water, pour over the fish. | 生粉水勾芡，淋在鱼上。',
  ],
  garlic_steamed_prawn: [
    'Butterfly the prawns (cut along the back), lay on a plate. | 虾开背，排在盘上。',
    'Fry lots of chopped garlic until light golden; spoon on the prawns. | 多放蒜米炒到微黄，铺在虾上。',
    'Steam on high 5–6 min. Drizzle soy sauce, add spring onion. | 大火蒸 5–6 分钟，淋酱油撒青葱。',
  ],
  prawn_egg: [
    'Fry prawns until just pink; set aside. | 虾炒到刚变红，盛起。',
    'Beat eggs with salt, pour into the pan, add prawns, fold gently until just set. | 鸡蛋加盐打散倒入锅，放虾，轻轻推到刚凝固。',
    'Add spring onion. | 撒青葱。',
  ],
  chai_poh_egg: [
    'Rinse and dry the chai poh, fry until fragrant. | 菜脯洗净沥干，炒香。',
    'Pour in beaten egg with spring onion; fry until crisp at the edges, flip. | 倒入加了青葱的蛋液，煎到边缘酥脆再翻面。',
  ],
  long_bean_egg: [
    'Cut long beans small; fry with garlic and a splash of water until tender. | 长豆切小段，加蒜米和少许水炒软。',
    'Pour in beaten egg, let it set, toss, season with salt. | 倒入蛋液，稍凝固后炒散，加盐调味。',
  ],
  salted_egg_bitter_gourd: [
    'Slice bitter gourd, rub with salt 10 min, rinse. | 苦瓜切片，用盐抓 10 分钟后冲洗。',
    'Mash the salted egg (cooked) yolk and white separately. | 熟咸蛋的蛋黄和蛋白分别压碎。',
    'Fry garlic and the yolk until foamy, add bitter gourd, then the white. Toss until soft. | 爆香蒜米和蛋黄到起泡，加苦瓜，再放蛋白，炒到软。',
  ],
  mixed_veg: [
    'Fry garlic, add carrot first (it takes longest). | 爆香蒜米，先放红萝卜（最久熟）。',
    'Add broccoli, mushrooms and cabbage with a splash of water, cover 2 min. | 加西兰花、蘑菇和包菜，少许水，盖 2 分钟。',
    'Add oyster sauce; thicken with corn flour water. | 加蚝油，生粉水勾芡。',
  ],
  watercress_soup: [
    'Blanch the pork; rinse. | 猪肉汆烫洗净。',
    'Boil 1.5 L water, add pork and carrot, simmer 45 min. | 1.5 升水煮滚，放猪肉和红萝卜，小火煮 45 分钟。',
    'Add watercress, simmer 30 min more. Salt to taste. | 放西洋菜再煮 30 分钟，加盐调味。',
  ],
  lotus_root_soup: [
    'Soak peanuts 1 hour. Blanch the pork. Peel and slice lotus root. | 花生泡 1 小时。猪肉汆烫。莲藕去皮切片。',
    'Put everything in 2 L water with the carrot, simmer 1.5–2 hours. | 全部放进 2 升水加红萝卜，小火煲 1.5–2 小时。',
    'Salt to taste. | 加盐调味。',
  ],
  winter_melon_soup: [
    'Peel and cube winter melon. Rinse dried shrimp. | 冬瓜去皮切块。虾米洗净。',
    'Boil chicken, dried shrimp and ginger in 1.5 L water 30 min. | 鸡肉、虾米和姜加 1.5 升水煮 30 分钟。',
    'Add winter melon, simmer 20 min until clear and soft. Salt to taste. | 放冬瓜煮 20 分钟到透明软烂，加盐调味。',
  ],
  corn_rib_soup: [
    'Blanch pork ribs; rinse. Cut corn into rounds. | 排骨汆烫洗净。玉米切段。',
    'Simmer ribs, corn and carrot in 2 L water 1.5 hours. Salt to taste. | 排骨、玉米和红萝卜加 2 升水小火煮 1.5 小时，加盐调味。',
  ],
  seaweed_egg_soup: [
    'Boil 800 ml water with the stock cube. | 800 毫升水加高汤块煮滚。',
    'Add torn seaweed, then drizzle in beaten egg while stirring slowly. | 放撕碎的紫菜，再边慢慢搅边淋入蛋液。',
    'Add sesame oil and spring onion. | 加麻油和青葱。',
  ],
  tofu_veg_soup: [
    'Fry garlic, add water and the stock cube, bring to the boil. | 爆香蒜米，加水和高汤块煮滚。',
    'Drop in small balls of minced meat and the tofu, cook 5 min. | 放入捏成小球的肉碎和豆腐，煮 5 分钟。',
    'Add bok choy 1 min, salt to taste. | 放小白菜煮 1 分钟，加盐调味。',
  ],
  clam_ginger_soup: [
    'Soak clams in salted water 30 min to clean out sand. | 啦啦泡盐水 30 分钟吐沙。',
    'Boil water with lots of shredded ginger. | 水加大量姜丝煮滚。',
    'Add clams and a splash of hua tiao; cook until they open (throw away any that stay shut). Add spring onion. | 放啦啦和少许花雕酒，煮到开口（没开的不要吃），撒青葱。',
  ],
  mee_sua_soup: [
    'Boil water with ginger; add small balls of minced meat, cook 5 min. | 水加姜煮滚，放入肉碎小球煮 5 分钟。',
    'Add mee sua (it cooks in 1–2 min) and bok choy. | 放面线（1–2 分钟就熟）和小白菜。',
    'Crack in an egg, stir gently, salt to taste (mee sua is already salty). | 打入鸡蛋轻轻拌，加盐调味（面线本身有咸味）。',
  ],
}

/** A known dish's steps in the language shown, or [] if we don't have them. */
export function dishSteps(id: string | undefined, lang: 'en' | 'zh'): string[] {
  if (!id) return []
  return (STEPS[id] ?? []).map((s) => {
    const [en, zh] = s.split(' | ')
    return (lang === 'zh' ? zh : en) ?? en
  })
}

/** For tests. */
export const STEP_IDS = Object.keys(STEPS)
