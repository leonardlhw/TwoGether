/**
 * Malaysian home dishes we can suggest: Malay, Chinese, Indian, Nyonya, mamak, Malaysian-style
 * western, and kuih & sweets. Each lists what goes in it (ids from ingredients.ts); salt, sugar, oil
 * and water are taken for granted.
 */
import { BASICS, ING, PORK } from './ingredients'

export type Style = 'malay' | 'chinese' | 'indian' | 'nyonya' | 'mamak' | 'western' | 'sweet'

export const STYLES: { id: Style; emoji: string; label: string }[] = [
  { id: 'malay', emoji: '🌶️', label: 'Malay' },
  { id: 'chinese', emoji: '🥢', label: 'Chinese' },
  { id: 'indian', emoji: '🍛', label: 'Indian' },
  { id: 'nyonya', emoji: '🌺', label: 'Nyonya' },
  { id: 'mamak', emoji: '🫓', label: 'Mamak' },
  { id: 'western', emoji: '🍝', label: 'Western' },
  { id: 'sweet', emoji: '🍡', label: 'Kuih & sweets' },
]

export type MenuSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack'

export interface Dish {
  id: string
  en: string
  zh: string
  style: Style
  /** Meals it suits. */
  slots: MenuSlot[]
  /** 0 not spicy … 3 very. */
  spice: 0 | 1 | 2 | 3
  /** About how long, start to finish. */
  mins: number
  /** What's needed (ids), without the basics. */
  ings: string[]
}

// [id, English, 中文, style, meals (b l d s), spice, minutes, ingredients]
type Row = [string, string, string, Style, string, 0 | 1 | 2 | 3, number, string]
const ROWS: Row[] = [
  // Malay
  ['nasi_lemak', 'Nasi lemak', '椰浆饭', 'malay', 'bl', 2, 60, 'rice,santan,pandan,anchovies,peanut,egg,cucumber,dried_chili,shallot,garlic,belacan,tamarind'],
  ['nasi_goreng_kampung', 'Nasi goreng kampung', '乡村炒饭', 'malay', 'ld', 2, 20, 'rice,anchovies,kangkung,bird_chili,shallot,garlic,egg,soy_sauce'],
  ['ayam_masak_merah', 'Ayam masak merah', '茄汁辣椒鸡', 'malay', 'ld', 2, 45, 'chicken,tomato_sauce,dried_chili,onion,garlic,ginger,shallot,tomato,lemongrass'],
  ['ayam_masak_kicap', 'Ayam masak kicap', '甜酱油鸡', 'malay', 'ld', 0, 40, 'chicken,kicap_manis,soy_sauce,onion,garlic,ginger,potato,star_anise,cinnamon'],
  ['rendang_daging', 'Beef rendang', '仁当牛肉', 'malay', 'd', 2, 150, 'beef,santan,coconut,lemongrass,galangal,ginger,shallot,garlic,dried_chili,lime_leaf,turmeric,palm_sugar'],
  ['rendang_ayam', 'Chicken rendang', '仁当鸡', 'malay', 'd', 2, 90, 'chicken,santan,coconut,lemongrass,ginger,shallot,garlic,dried_chili,turmeric_powder,palm_sugar'],
  ['asam_pedas', 'Asam pedas fish', '亚参辣鱼', 'malay', 'ld', 3, 40, 'fish,tamarind,dried_chili,shallot,garlic,lemongrass,okra,tomato,belacan'],
  ['sambal_udang', 'Sambal prawns', '叁巴虾', 'malay', 'ld', 3, 30, 'prawn,dried_chili,shallot,garlic,belacan,tamarind,onion'],
  ['sambal_sotong', 'Sambal squid', '叁巴苏东', 'malay', 'ld', 3, 30, 'squid,dried_chili,shallot,garlic,belacan,tamarind,onion'],
  ['sambal_telur', 'Sambal eggs', '叁巴蛋', 'malay', 'ld', 2, 25, 'egg,dried_chili,shallot,garlic,onion,tamarind,belacan'],
  ['ikan_goreng_kunyit', 'Turmeric fried fish', '黄姜炸鱼', 'malay', 'ld', 1, 25, 'fish,turmeric_powder,chili_powder'],
  ['ayam_goreng_berempah', 'Spiced fried chicken', '香料炸鸡', 'malay', 'ld', 1, 50, 'chicken,turmeric_powder,chili_powder,curry_leaf,lemongrass,ginger,garlic,shallot,cornstarch'],
  ['ayam_percik', 'Ayam percik', '椰浆烤鸡', 'malay', 'd', 1, 60, 'chicken,santan,lemongrass,turmeric_powder,shallot,garlic,dried_chili'],
  ['kari_ayam', 'Chicken curry', '咖喱鸡', 'malay', 'ld', 2, 50, 'chicken,potato,curry_powder,santan,onion,garlic,ginger,curry_leaf,star_anise,cinnamon'],
  ['udang_lemak_cili_api', 'Prawns in spicy coconut gravy', '椰浆辣椒虾', 'malay', 'ld', 2, 30, 'prawn,santan,bird_chili,turmeric_powder,lemongrass,shallot'],
  ['tom_yam', 'Tom yam', '冬炎汤', 'malay', 'ld', 3, 30, 'prawn,squid,lemongrass,galangal,lime_leaf,bird_chili,lime,mushroom,tomato,fish_sauce,onion'],
  ['sayur_lodeh', 'Sayur lodeh', '椰浆杂菜', 'malay', 'ld', 1, 40, 'cabbage,long_bean,carrot,tofu,tempeh,santan,turmeric_powder,shallot,garlic,dried_shrimp'],
  ['kangkung_belacan', 'Kangkung belacan', '马来风光', 'malay', 'ld', 2, 10, 'kangkung,belacan,garlic,shallot,bird_chili,dried_shrimp'],
  ['terung_sambal', 'Sambal brinjal', '叁巴茄子', 'malay', 'ld', 2, 20, 'brinjal,dried_chili,shallot,garlic,belacan,dried_shrimp'],
  ['telur_dadar', 'Malay omelette', '马来煎蛋', 'malay', 'bld', 1, 10, 'egg,onion,bird_chili,spring_onion'],
  ['sup_ayam', 'Malay chicken soup', '马来鸡汤', 'malay', 'ld', 0, 45, 'chicken,potato,carrot,onion,garlic,ginger,star_anise,cinnamon'],
  ['sup_tulang', 'Beef bone soup', '牛骨汤', 'malay', 'd', 1, 120, 'beef,potato,carrot,tomato,onion,star_anise,cinnamon'],
  ['bubur_ayam', 'Malay chicken porridge', '马来鸡肉粥', 'malay', 'b', 0, 45, 'rice,chicken,ginger,shallot,spring_onion'],
  ['mee_rebus', 'Mee rebus', '马来卤面', 'malay', 'l', 1, 60, 'yellow_mee,sweet_potato,dried_shrimp,egg,bean_sprout,lime,tofu,shallot,chili_paste'],
  ['bihun_goreng', 'Fried bihun', '马来炒米粉', 'malay', 'bl', 1, 20, 'bee_hoon,chicken,cabbage,carrot,egg,chili_paste,soy_sauce,garlic'],
  ['satay', 'Chicken satay', '沙爹', 'malay', 'd', 1, 90, 'chicken,lemongrass,turmeric_powder,shallot,garlic,peanut,cucumber,onion,palm_sugar'],
  ['roti_john', 'Roti john', '马来煎蛋面包', 'malay', 'bld', 0, 20, 'bread,egg,minced_meat,onion,mayonnaise,chili_sauce'],
  ['ikan_bakar', 'Ikan bakar', '马来烧鱼', 'malay', 'd', 2, 40, 'fish,dried_chili,shallot,garlic,turmeric_powder,lime,belacan'],
  // Chinese
  ['chicken_rice', 'Hainanese chicken rice', '海南鸡饭', 'chinese', 'ld', 0, 75, 'chicken,rice,ginger,garlic,pandan,spring_onion,cucumber,soy_sauce,sesame_oil,chili,lime'],
  ['char_kuey_teow', 'Char kuey teow', '炒粿条', 'chinese', 'ld', 2, 15, 'kuey_teow,prawn,lap_cheong,egg,bean_sprout,chili_paste,dark_soy,soy_sauce,garlic'],
  ['wantan_mee', 'Wantan mee', '云吞面', 'chinese', 'l', 0, 25, 'egg_noodle,char_siu,choy_sum,oyster_sauce,dark_soy,sesame_oil'],
  ['kolo_mee', 'Dry minced meat noodles', '干捞面', 'chinese', 'bl', 0, 20, 'egg_noodle,minced_meat,shallot,soy_sauce,spring_onion,choy_sum'],
  ['hokkien_mee', 'Hokkien mee (KL)', '福建炒面', 'chinese', 'd', 0, 20, 'yellow_mee,pork,prawn,cabbage,dark_soy,garlic'],
  ['bak_kut_teh', 'Bak kut teh', '肉骨茶', 'chinese', 'd', 0, 90, 'pork,bkt_herbs,garlic,shiitake,tau_pok,dark_soy,soy_sauce'],
  ['steamed_fish', 'Steamed fish', '清蒸鱼', 'chinese', 'd', 0, 20, 'fish,ginger,spring_onion,soy_sauce,sesame_oil,coriander'],
  ['sweet_sour_chicken', 'Sweet and sour chicken', '咕噜鸡', 'chinese', 'd', 0, 35, 'chicken,bell_pepper,onion,tomato_sauce,vinegar,cornstarch,egg'],
  ['sweet_sour_pork', 'Sweet and sour pork', '咕噜肉', 'chinese', 'd', 0, 40, 'pork,bell_pepper,onion,tomato_sauce,vinegar,cornstarch,egg'],
  ['kung_pao_chicken', 'Kung pao chicken', '宫保鸡丁', 'chinese', 'd', 2, 25, 'chicken,dried_chili,peanut,dark_soy,soy_sauce,vinegar,garlic,ginger,spring_onion,cornstarch'],
  ['ginger_onion_chicken', 'Ginger and spring onion chicken', '姜葱鸡', 'chinese', 'ld', 0, 25, 'chicken,ginger,spring_onion,oyster_sauce,soy_sauce,sesame_oil,cornstarch'],
  ['sesame_oil_chicken', 'Sesame oil chicken', '麻油鸡', 'chinese', 'd', 0, 40, 'chicken,ginger,sesame_oil,hua_tiao,soy_sauce'],
  ['mushroom_chicken', 'Braised mushroom chicken', '香菇焖鸡', 'chinese', 'd', 0, 45, 'chicken,shiitake,ginger,garlic,oyster_sauce,dark_soy'],
  ['claypot_chicken_rice', 'Claypot chicken rice', '瓦煲鸡饭', 'chinese', 'd', 0, 50, 'rice,chicken,lap_cheong,salted_fish,shiitake,dark_soy,oyster_sauce,ginger,spring_onion'],
  ['butter_prawn', 'Butter prawns', '奶油虾', 'chinese', 'd', 1, 25, 'prawn,butter,curry_leaf,bird_chili,evaporated_milk,egg'],
  ['salted_egg_chicken', 'Salted egg chicken', '咸蛋鸡', 'chinese', 'd', 1, 35, 'chicken,salted_egg,butter,curry_leaf,bird_chili,cornstarch,egg'],
  ['lor_bak', 'Braised pork belly and eggs', '卤肉卤蛋', 'chinese', 'd', 0, 90, 'pork_belly,egg,dark_soy,soy_sauce,garlic,star_anise,cinnamon'],
  ['mapo_tofu', 'Mapo tofu', '麻婆豆腐', 'chinese', 'ld', 2, 20, 'tofu,minced_meat,chili_paste,garlic,spring_onion,cornstarch,soy_sauce'],
  ['braised_tofu', 'Braised tofu', '红烧豆腐', 'chinese', 'ld', 0, 25, 'tofu,minced_meat,mushroom,oyster_sauce,carrot,spring_onion,cornstarch'],
  ['tomato_egg', 'Tomato egg', '番茄炒蛋', 'chinese', 'bld', 0, 10, 'tomato,egg,spring_onion,tomato_sauce'],
  ['steamed_egg', 'Steamed egg', '蒸水蛋', 'chinese', 'ld', 0, 15, 'egg,soy_sauce,spring_onion,sesame_oil'],
  ['omelette', 'Spring onion omelette', '葱花煎蛋', 'chinese', 'bld', 0, 5, 'egg,spring_onion,soy_sauce'],
  ['bitter_gourd_egg', 'Bitter gourd with egg', '苦瓜炒蛋', 'chinese', 'ld', 0, 15, 'bitter_gourd,egg,garlic'],
  ['garlic_choy_sum', 'Garlic choy sum', '蒜蓉炒菜心', 'chinese', 'ld', 0, 8, 'choy_sum,garlic,oyster_sauce'],
  ['oyster_kailan', 'Kailan in oyster sauce', '蚝油芥兰', 'chinese', 'ld', 0, 8, 'kailan,oyster_sauce,garlic'],
  ['oyster_lettuce', 'Lettuce in oyster sauce', '蚝油生菜', 'chinese', 'ld', 0, 5, 'lettuce,oyster_sauce,garlic'],
  ['fried_cabbage', 'Stir-fried cabbage', '炒包菜', 'chinese', 'ld', 0, 10, 'cabbage,garlic,dried_shrimp,dried_chili'],
  ['broccoli_prawn', 'Broccoli with prawns', '西兰花炒虾', 'chinese', 'ld', 0, 15, 'broccoli,prawn,garlic,oyster_sauce,cornstarch'],
  ['long_bean_mince', 'Long beans with minced meat', '肉碎炒长豆', 'chinese', 'ld', 0, 15, 'long_bean,minced_meat,garlic,dried_shrimp'],
  ['taugeh_salted_fish', 'Bean sprouts with salted fish', '咸鱼炒豆芽', 'chinese', 'ld', 0, 10, 'bean_sprout,salted_fish,garlic,spring_onion'],
  ['egg_fried_rice', 'Egg fried rice', '蛋炒饭', 'chinese', 'ld', 0, 15, 'rice,egg,spring_onion,soy_sauce,garlic'],
  ['fish_porridge', 'Fish porridge', '鱼片粥', 'chinese', 'b', 0, 40, 'rice,fish,ginger,spring_onion'],
  ['minced_porridge', 'Minced meat porridge', '肉碎粥', 'chinese', 'b', 0, 40, 'rice,minced_meat,ginger,spring_onion,egg'],
  ['pan_mee', 'Pan mee', '板面', 'chinese', 'l', 1, 45, 'flour,anchovies,minced_meat,mushroom,spinach,egg'],
  ['curry_mee', 'Curry mee', '咖喱面', 'chinese', 'l', 2, 60, 'yellow_mee,bee_hoon,curry_powder,santan,chicken,tau_pok,bean_sprout,chili_paste,lemongrass'],
  ['fish_ball_noodle', 'Fish ball noodle soup', '鱼丸米粉汤', 'chinese', 'bl', 0, 15, 'fish_ball,bee_hoon,choy_sum,garlic,spring_onion'],
  ['abc_soup', 'ABC soup', 'ABC汤', 'chinese', 'd', 0, 60, 'chicken,potato,carrot,tomato,onion,corn'],
  ['chinese_bihun', 'Chinese fried bihun', '炒米粉', 'chinese', 'bl', 0, 20, 'bee_hoon,cabbage,carrot,egg,shiitake,dark_soy,soy_sauce,garlic'],
  ['luncheon_egg', 'Luncheon meat and egg', '午餐肉煎蛋', 'chinese', 'b', 0, 10, 'luncheon_meat,egg'],
  ['soy_sauce_chicken', 'Soy sauce chicken', '豉油鸡', 'chinese', 'ld', 0, 40, 'chicken,soy_sauce,dark_soy,ginger,garlic,star_anise,spring_onion'],
  ['steamed_chicken_mushroom', 'Steamed chicken with mushrooms', '冬菇蒸鸡', 'chinese', 'ld', 0, 35, 'chicken,shiitake,ginger,oyster_sauce,soy_sauce,sesame_oil,cornstarch'],
  ['har_cheong_gai', 'Prawn paste chicken', '虾酱鸡', 'chinese', 'd', 0, 40, 'chicken_wing,shrimp_paste,hua_tiao,cornstarch,flour,sesame_oil'],
  ['black_bean_ribs', 'Steamed pork ribs with black beans', '豆豉蒸排骨', 'chinese', 'd', 0, 35, 'pork,black_bean,garlic,soy_sauce,cornstarch,chili'],
  ['salted_fish_patty', 'Steamed minced meat with salted fish', '咸鱼蒸肉饼', 'chinese', 'ld', 0, 25, 'minced_meat,salted_fish,soy_sauce,cornstarch,spring_onion'],
  ['pork_trotter_vinegar', 'Pork in black vinegar', '黑醋猪脚', 'chinese', 'd', 0, 120, 'pork,black_vinegar,ginger,dark_soy,egg'],
  ['sweet_sour_fish', 'Sweet and sour fish', '酸甜鱼', 'chinese', 'd', 0, 30, 'fish,onion,tomato,bell_pepper,tomato_sauce,vinegar,cornstarch'],
  ['garlic_steamed_prawn', 'Garlic steamed prawns', '蒜蓉蒸虾', 'chinese', 'd', 0, 15, 'prawn,garlic,soy_sauce,spring_onion'],
  ['prawn_egg', 'Prawns with scrambled egg', '虾仁炒蛋', 'chinese', 'ld', 0, 10, 'prawn,egg,spring_onion'],
  ['chai_poh_egg', 'Chai poh omelette', '菜脯蛋', 'chinese', 'bld', 0, 10, 'egg,chai_poh,spring_onion'],
  ['long_bean_egg', 'Long beans with egg', '长豆炒蛋', 'chinese', 'ld', 0, 10, 'long_bean,egg,garlic'],
  ['salted_egg_bitter_gourd', 'Salted egg bitter gourd', '咸蛋苦瓜', 'chinese', 'ld', 0, 15, 'bitter_gourd,salted_egg,garlic'],
  ['mixed_veg', 'Stir-fried mixed vegetables', '炒杂菜', 'chinese', 'ld', 0, 15, 'carrot,cabbage,broccoli,mushroom,garlic,oyster_sauce,cornstarch'],
  ['watercress_soup', 'Watercress soup', '西洋菜汤', 'chinese', 'd', 0, 90, 'watercress,pork,carrot'],
  ['lotus_root_soup', 'Lotus root soup', '莲藕汤', 'chinese', 'd', 0, 120, 'lotus_root,pork,peanut,carrot'],
  ['winter_melon_soup', 'Winter melon soup', '冬瓜汤', 'chinese', 'd', 0, 60, 'winter_melon,chicken,dried_shrimp,ginger'],
  ['corn_rib_soup', 'Corn and pork rib soup', '玉米排骨汤', 'chinese', 'd', 0, 90, 'corn,pork,carrot'],
  ['seaweed_egg_soup', 'Seaweed egg drop soup', '紫菜蛋花汤', 'chinese', 'ld', 0, 10, 'seaweed,egg,spring_onion,sesame_oil,stock'],
  ['tofu_veg_soup', 'Tofu and vegetable soup', '豆腐青菜汤', 'chinese', 'ld', 0, 15, 'tofu,bok_choy,minced_meat,garlic,stock'],
  ['clam_ginger_soup', 'Clams in ginger soup', '姜丝啦啦汤', 'chinese', 'd', 0, 15, 'clam,ginger,hua_tiao,spring_onion'],
  ['mee_sua_soup', 'Mee sua soup', '面线汤', 'chinese', 'bl', 0, 15, 'mee_sua,egg,minced_meat,bok_choy,ginger'],
  // More Malaysian Chinese home dishes (家常菜)
  ['napa_dried_shrimp', 'Napa cabbage with dried shrimp', '虾米炒白菜', 'chinese', 'ld', 0, 15, 'napa_cabbage,dried_shrimp,garlic,oyster_sauce'],
  ['napa_glass_noodle', 'Napa cabbage and glass noodle pot', '白菜粉丝煲', 'chinese', 'ld', 0, 20, 'napa_cabbage,glass_noodle,dried_shrimp,garlic,shiitake,oyster_sauce'],
  ['sweet_potato_leaf_garlic', 'Garlic sweet potato leaves', '蒜蓉炒番薯叶', 'chinese', 'ld', 0, 8, 'sweet_potato_leaf,garlic,oyster_sauce'],
  ['kangkung_fu_yu', 'Kangkung with fermented bean curd', '腐乳炒蕹菜', 'chinese', 'ld', 1, 8, 'kangkung,fermented_tofu,garlic,chili'],
  ['brinjal_minced', 'Brinjal with minced meat', '肉碎炒茄子', 'chinese', 'ld', 1, 20, 'brinjal,minced_meat,garlic,taucu,oyster_sauce,chili'],
  ['steamed_tofu_mince', 'Steamed tofu with minced meat', '肉碎蒸豆腐', 'chinese', 'ld', 0, 20, 'tofu,minced_meat,soy_sauce,oyster_sauce,spring_onion,garlic'],
  ['fried_tofu_soy', 'Pan-fried tofu with soy sauce', '酱油煎豆腐', 'chinese', 'ld', 0, 15, 'tofu,soy_sauce,oyster_sauce,spring_onion,garlic'],
  ['yam_rice', 'Yam rice', '芋头饭', 'chinese', 'ld', 0, 45, 'rice,yam,dried_shrimp,shiitake,shallot,dark_soy,lap_cheong'],
  ['pumpkin_rice', 'Pumpkin rice', '金瓜饭', 'chinese', 'ld', 0, 40, 'rice,pumpkin,dried_shrimp,shiitake,garlic,soy_sauce'],
  ['lap_cheong_rice', 'Chinese sausage rice', '腊肠饭', 'chinese', 'ld', 0, 35, 'rice,lap_cheong,shiitake,soy_sauce,dark_soy,spring_onion'],
  ['char_siu_rice', 'Char siu rice', '叉烧饭', 'chinese', 'ld', 0, 15, 'rice,char_siu,cucumber,egg,dark_soy,sesame_oil'],
  ['wat_tan_hor', 'Silky egg gravy kuey teow', '滑蛋河粉', 'chinese', 'ld', 0, 25, 'kuey_teow,egg,prawn,chicken,choy_sum,cornstarch,soy_sauce,dark_soy,garlic'],
  ['pork_noodle_soup', 'Pork noodle soup', '猪肉粉', 'chinese', 'bld', 0, 30, 'bee_hoon,minced_meat,pork,choy_sum,anchovies,garlic,spring_onion'],
  ['meatball_soup', 'Meatball glass noodle soup', '肉丸冬粉汤', 'chinese', 'ld', 0, 25, 'minced_meat,glass_noodle,napa_cabbage,garlic,cornstarch,spring_onion'],
  ['kiam_chye_soup', 'Salted vegetable pork soup', '咸菜猪肉汤', 'chinese', 'ld', 0, 40, 'pickled_mustard,pork,tomato,tofu,ginger'],
  ['herbal_chicken_soup', 'Red date and goji chicken soup', '红枣枸杞鸡汤', 'chinese', 'ld', 0, 60, 'chicken,red_date,goji,ginger,shiitake'],
  ['bitter_gourd_rib_soup', 'Bitter gourd pork rib soup', '苦瓜排骨汤', 'chinese', 'ld', 0, 60, 'bitter_gourd,pork,red_date,ginger'],
  ['century_egg_porridge', 'Century egg and pork porridge', '皮蛋瘦肉粥', 'chinese', 'bld', 0, 45, 'rice,century_egg,minced_meat,ginger,spring_onion'],
  ['three_egg_spinach', 'Spinach with three eggs', '三蛋苋菜', 'chinese', 'ld', 0, 15, 'spinach,century_egg,salted_egg,egg,garlic'],
  ['kam_heong_prawn', 'Kam heong prawns', '甘香虾', 'chinese', 'ld', 2, 25, 'prawn,curry_leaf,dried_shrimp,curry_powder,bird_chili,garlic,shallot,oyster_sauce,butter'],
  ['marmite_chicken', 'Marmite chicken', '妈蜜鸡', 'chinese', 'ld', 0, 30, 'chicken,marmite,honey,cornstarch,garlic,sesame_oil'],
  ['nam_yu_wings', 'Nam yu fried chicken wings', '南乳炸鸡翅', 'chinese', 'lds', 0, 40, 'chicken_wing,nam_yu,garlic,sugar,cornstarch'],
  ['ginger_onion_beef', 'Ginger and spring onion beef', '姜葱牛肉', 'chinese', 'ld', 0, 20, 'beef,ginger,spring_onion,oyster_sauce,soy_sauce,cornstarch'],
  ['black_pepper_beef', 'Black pepper beef', '黑椒牛柳', 'chinese', 'ld', 1, 20, 'beef,black_pepper,onion,bell_pepper,oyster_sauce,garlic,cornstarch'],
  ['hua_tiao_chicken', 'Hua tiao wine chicken', '花雕鸡', 'chinese', 'ld', 0, 35, 'chicken,hua_tiao,ginger,shallot,garlic,dark_soy,oyster_sauce,spring_onion'],
  ['sesame_ginger_egg', 'Sesame oil ginger omelette', '麻油姜丝煎蛋', 'chinese', 'bld', 0, 10, 'egg,ginger,sesame_oil,soy_sauce'],
  ['fried_fish_soy', 'Pan-fried fish with soy sauce', '香煎鱼淋豉油', 'chinese', 'ld', 0, 20, 'fish,soy_sauce,ginger,spring_onion,garlic'],
  ['chili_lala', 'Spicy stir-fried clams', '辣炒啦啦', 'chinese', 'ld', 2, 15, 'clam,chili_paste,garlic,ginger,bird_chili,oyster_sauce'],
  // Indian
  ['indian_chicken_curry', 'Indian chicken curry', '印度咖喱鸡', 'indian', 'ld', 2, 50, 'chicken,potato,curry_powder,onion,garlic,ginger,curry_leaf,tomato,santan,cinnamon,star_anise'],
  ['dhal_curry', 'Dhal curry', '扁豆咖喱', 'indian', 'bld', 1, 40, 'dhal,onion,garlic,turmeric_powder,curry_leaf,tomato,dried_chili,carrot,potato'],
  ['fish_curry', 'Fish curry', '咖喱鱼', 'indian', 'ld', 2, 40, 'fish,okra,brinjal,tomato,curry_powder,tamarind,santan,onion,curry_leaf'],
  ['mutton_curry', 'Mutton curry', '咖喱羊肉', 'indian', 'd', 2, 90, 'mutton,potato,curry_powder,onion,garlic,ginger,curry_leaf,cinnamon,star_anise,tomato'],
  ['chicken_varuval', 'Chicken varuval', '干咖喱鸡', 'indian', 'd', 2, 45, 'chicken,curry_powder,onion,curry_leaf,black_pepper,garlic,ginger'],
  ['egg_curry', 'Egg curry', '咖喱蛋', 'indian', 'ld', 2, 30, 'egg,potato,curry_powder,onion,tomato,santan,curry_leaf'],
  ['potato_poriyal', 'Spiced potato fry', '印度炒马铃薯', 'indian', 'ld', 1, 25, 'potato,turmeric_powder,chili_powder,curry_leaf,onion'],
  ['cabbage_poriyal', 'Cabbage with coconut', '椰丝炒包菜', 'indian', 'ld', 1, 15, 'cabbage,coconut,curry_leaf,turmeric_powder,dried_chili,onion'],
  ['rasam', 'Rasam', '辣酸汤', 'indian', 'ld', 2, 25, 'tamarind,tomato,black_pepper,garlic,curry_leaf'],
  ['chicken_briyani', 'Chicken briyani', '印度鸡肉香饭', 'indian', 'ld', 1, 90, 'rice,chicken,onion,ginger,garlic,curry_powder,tomato,cinnamon,star_anise,butter,coriander'],
  ['thosai', 'Thosai', '多赛', 'indian', 'b', 0, 15, 'thosai_batter,coconut,dhal'],
  // Mamak
  ['roti_canai', 'Roti canai with dhal', '印度煎饼配扁豆', 'mamak', 'b', 0, 15, 'roti_canai,dhal,onion'],
  ['roti_telur', 'Roti telur', '鸡蛋印度煎饼', 'mamak', 'b', 0, 10, 'roti_canai,egg,onion'],
  ['mee_goreng_mamak', 'Mee goreng mamak', '嘛嘛炒面', 'mamak', 'ld', 2, 20, 'yellow_mee,tofu,potato,egg,bean_sprout,choy_sum,chili_paste,kicap_manis,tomato_sauce,lime,garlic'],
  ['maggi_goreng', 'Maggi goreng', '炒快熟面', 'mamak', 'lds', 1, 15, 'instant_noodle,egg,choy_sum,chili_paste,kicap_manis,onion,garlic'],
  ['maggi_soup', 'Maggi soup with egg', '鸡蛋快熟面汤', 'mamak', 'lds', 0, 8, 'instant_noodle,egg,choy_sum'],
  ['nasi_goreng_pattaya', 'Nasi goreng pattaya', '蛋包炒饭', 'mamak', 'ld', 1, 25, 'rice,egg,chicken,onion,tomato_sauce,chili_sauce,garlic'],
  ['murtabak', 'Murtabak', '肉饼煎饼', 'mamak', 'ld', 1, 30, 'roti_canai,minced_meat,egg,onion,curry_powder'],
  ['roti_bakar', 'Kaya butter toast', '咖椰牛油烤面包', 'mamak', 'bs', 0, 5, 'bread,kaya,butter'],
  ['half_boiled_eggs', 'Half-boiled eggs', '半生熟蛋', 'mamak', 'bs', 0, 8, 'egg,soy_sauce,white_pepper'],
  ['teh_tarik', 'Teh tarik', '拉茶', 'mamak', 'bs', 0, 10, 'tea,condensed_milk,evaporated_milk'],
  // Nyonya
  ['ayam_pongteh', 'Ayam pongteh', '娘惹豆酱鸡', 'nyonya', 'd', 0, 60, 'chicken,potato,taucu,dark_soy,shallot,garlic,shiitake,palm_sugar'],
  ['babi_pongteh', 'Babi pongteh', '娘惹豆酱猪肉', 'nyonya', 'd', 0, 75, 'pork_belly,taucu,potato,dark_soy,shiitake,shallot,garlic'],
  ['asam_laksa', 'Asam laksa', '亚参叻沙', 'nyonya', 'l', 3, 75, 'bee_hoon,fish,tamarind,lemongrass,galangal,dried_chili,shallot,belacan,cucumber,onion'],
  ['laksa_lemak', 'Curry laksa', '咖喱叻沙', 'nyonya', 'l', 2, 60, 'yellow_mee,bee_hoon,santan,chicken,prawn,tau_pok,bean_sprout,lemongrass,chili_paste,curry_powder,dried_shrimp'],
  ['kari_kapitan', 'Kari kapitan', '甲必丹咖喱鸡', 'nyonya', 'd', 2, 60, 'chicken,santan,lemongrass,galangal,turmeric_powder,dried_chili,shallot,garlic,lime_leaf,belacan,lime'],
  ['chap_chye', 'Nyonya chap chye', '娘惹杂菜', 'nyonya', 'ld', 0, 30, 'cabbage,glass_noodle,fucuk,shiitake,carrot,taucu,garlic,dried_shrimp'],
  ['otak_otak', 'Otak-otak', '乌达乌达', 'nyonya', 'ls', 2, 60, 'fish,santan,egg,lemongrass,dried_chili,shallot,turmeric_powder,lime_leaf'],
  ['inche_kabin', 'Inche kabin fried chicken', '娘惹炸鸡', 'nyonya', 'd', 1, 45, 'chicken_wing,curry_powder,santan,cornstarch,soy_sauce'],
  // Western, Malaysian style
  ['chicken_chop', 'Black pepper chicken chop', '黑椒鸡扒', 'western', 'd', 1, 40, 'chicken,black_pepper,butter,onion,flour,potato,cabbage,mayonnaise,garlic'],
  ['bolognese', 'Spaghetti bolognese', '肉酱意大利面', 'western', 'ld', 0, 30, 'pasta,minced_meat,tomato_sauce,onion,garlic,tomato,cheese'],
  ['aglio_olio', 'Prawn aglio olio', '蒜香虾意大利面', 'western', 'ld', 1, 20, 'pasta,garlic,bird_chili,prawn,butter'],
  ['carbonara', 'Creamy carbonara', '奶油意大利面', 'western', 'ld', 0, 25, 'pasta,evaporated_milk,cheese,chicken,mushroom,egg,garlic'],
  ['fish_and_chips', 'Fish and chips', '炸鱼薯条', 'western', 'd', 0, 40, 'fish,flour,potato,egg,mayonnaise,lime'],
  ['mushroom_soup', 'Mushroom soup', '蘑菇汤', 'western', 'ld', 0, 30, 'mushroom,butter,onion,milk,flour,garlic,bread'],
  ['ramly_burger', 'Ramly-style burger', '拉面里汉堡', 'western', 'ds', 0, 20, 'bread,minced_meat,egg,cabbage,chili_sauce,mayonnaise'],
  ['baked_rice', 'Cheese baked rice', '芝士焗饭', 'western', 'ld', 0, 40, 'rice,chicken,cheese,onion,mushroom,milk,butter'],
  ['lamb_chop', 'Black pepper lamb chop', '黑椒羊扒', 'western', 'd', 1, 40, 'mutton,black_pepper,butter,onion,potato,garlic'],
  ['mac_cheese', 'Mac and cheese', '芝士通心粉', 'western', 'ld', 0, 30, 'pasta,cheese,milk,butter,flour'],
  ['chicken_salad', 'Grilled chicken salad', '烤鸡沙拉', 'western', 'ld', 0, 20, 'chicken,lettuce,cucumber,tomato,mayonnaise'],
  ['french_toast', 'French toast', '法式吐司', 'western', 'bs', 0, 10, 'bread,egg,milk,butter'],
  ['egg_sandwich', 'Egg mayo sandwich', '鸡蛋三明治', 'western', 'bs', 0, 10, 'bread,egg,mayonnaise,lettuce,cucumber'],
  ['pancakes', 'Pancakes', '松饼', 'western', 'bs', 0, 20, 'flour,egg,milk,butter'],
  ['oat_porridge', 'Oats with banana', '香蕉燕麦', 'western', 'b', 0, 5, 'oats,milk,banana'],
  ['sausage_egg', 'Sausage and eggs', '香肠煎蛋', 'western', 'b', 0, 10, 'sausage,egg,bread'],
  // Kuih & sweets
  ['pisang_goreng', 'Pisang goreng', '炸香蕉', 'sweet', 's', 0, 20, 'banana,flour'],
  ['kuih_keria', 'Kuih keria', '番薯甜甜圈', 'sweet', 's', 0, 45, 'sweet_potato,flour,palm_sugar'],
  ['cucur_udang', 'Cucur udang', '炸虾饼', 'sweet', 's', 0, 30, 'flour,prawn,bean_sprout,spring_onion'],
  ['bubur_cha_cha', 'Bubur cha cha', '摩摩喳喳', 'sweet', 's', 0, 40, 'sweet_potato,santan,pandan,sago'],
  ['sago_gula_melaka', 'Sago gula melaka', '椰糖西米露', 'sweet', 's', 0, 30, 'sago,santan,palm_sugar,pandan'],
  ['pengat_pisang', 'Pengat pisang', '香蕉椰浆糖水', 'sweet', 's', 0, 20, 'banana,santan,palm_sugar,pandan'],
  ['onde_onde', 'Onde-onde', '椰丝球', 'sweet', 's', 0, 45, 'glutinous_flour,palm_sugar,coconut,pandan'],
  ['red_bean_soup', 'Red bean soup', '红豆汤', 'sweet', 's', 0, 90, 'red_bean,pandan'],
  ['mung_bean_soup', 'Bubur kacang hijau', '绿豆汤', 'sweet', 's', 0, 60, 'mung_bean,santan,palm_sugar,pandan'],
  ['sweet_potato_soup', 'Sweet potato ginger soup', '番薯姜糖水', 'sweet', 's', 0, 30, 'sweet_potato,ginger,palm_sugar,pandan'],
  ['apam_balik', 'Apam balik', '曼煎糕', 'sweet', 's', 0, 30, 'flour,egg,peanut,butter,corn'],
]

const SLOT_LETTER: Record<string, MenuSlot> = {
  b: 'breakfast',
  l: 'lunch',
  d: 'dinner',
  s: 'snack',
}

export const DISHES: Dish[] = ROWS.map(([id, en, zh, style, slots, spice, mins, ings]) => ({
  id,
  en,
  zh,
  style,
  slots: [...slots].map((c) => SLOT_LETTER[c]),
  spice,
  mins,
  ings: ings.split(',').filter((i) => !BASICS.has(i)),
}))

export const DISH = new Map(DISHES.map((d) => [d.id, d]))

/** Has pork in it (so it's left out for "no pork"). */
export const hasPork = (ings: string[]) => ings.some((i) => PORK.has(i))

/** For tests: every ingredient a dish names is one we know. */
export function unknownIngredients(): string[] {
  return DISHES.flatMap((d) => d.ings.filter((i) => !ING.has(i)).map((i) => `${d.id}:${i}`))
}
