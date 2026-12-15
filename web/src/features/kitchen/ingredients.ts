/**
 * Ingredients we know: their names (English, Chinese, Malay and common spellings), what kind they
 * are, where they're usually kept and roughly how long they last there. Used to fill in a new
 * ingredient (type "taugeh" → Bean sprouts, Fridge, 2 days) and to match the kitchen to dishes.
 */

export type IngCat = 'meat' | 'seafood' | 'veg' | 'fruit' | 'egg' | 'tofu' | 'carb' | 'sauce' | 'spice' | 'dry'

export interface Ingredient {
  id: string
  en: string
  zh: string
  /** Other names people type: Malay, other Chinese words, plurals. Lower case. */
  aka: string[]
  cat: IngCat
  /** Where it usually goes. */
  place: PlaceId
  /** Roughly how many days it keeps there (0: don't track). */
  days: number
  /** Not always at the shop downstairs (a market or a bigger shop). */
  rare?: boolean
}

export type PlaceId = 'fridge' | 'freezer' | 'pantry' | 'rice' | 'spice' | 'counter'

export const PLACES: { id: PlaceId; emoji: string; label: string }[] = [
  { id: 'fridge', emoji: '🧊', label: 'Fridge' },
  { id: 'freezer', emoji: '❄️', label: 'Freezer' },
  { id: 'pantry', emoji: '🗄️', label: 'Cupboard' },
  { id: 'spice', emoji: '🧂', label: 'Spice rack' },
  { id: 'rice', emoji: '🍚', label: 'Rice bucket' },
  { id: 'counter', emoji: '🧺', label: 'Counter' },
]

export const CATS: { id: IngCat; emoji: string; label: string }[] = [
  { id: 'meat', emoji: '🍗', label: 'Meat' },
  { id: 'seafood', emoji: '🦐', label: 'Seafood' },
  { id: 'egg', emoji: '🥚', label: 'Eggs & dairy' },
  { id: 'tofu', emoji: '🧈', label: 'Tofu' },
  { id: 'veg', emoji: '🥬', label: 'Vegetables' },
  { id: 'fruit', emoji: '🍌', label: 'Fruit' },
  { id: 'carb', emoji: '🍜', label: 'Rice, noodles & bread' },
  { id: 'sauce', emoji: '🍶', label: 'Sauces' },
  { id: 'spice', emoji: '🌶️', label: 'Spices' },
  { id: 'dry', emoji: '🥫', label: 'Dry goods' },
]

// [id, English, 中文, other names (comma separated), kind, place, days, rare?]
type Row = [string, string, string, string, IngCat, PlaceId, number, 1?]
const ROWS: Row[] = [
  // Meat
  ['chicken', 'Chicken', '鸡肉', 'ayam,鸡,鸡腿,鸡胸,鸡胸肉,鸡腿肉,chicken breast,chicken thigh,drumstick', 'meat', 'fridge', 2],
  ['chicken_wing', 'Chicken wings', '鸡翅', 'kepak ayam,wings,鸡翅膀', 'meat', 'fridge', 2],
  ['beef', 'Beef', '牛肉', 'daging,daging lembu,牛', 'meat', 'fridge', 2],
  ['mutton', 'Mutton', '羊肉', 'kambing,lamb,羊', 'meat', 'fridge', 2],
  ['minced_meat', 'Minced meat', '肉碎', 'daging cincang,mince,minced chicken,minced pork,minced beef,绞肉,猪肉碎,鸡肉碎', 'meat', 'fridge', 1],
  ['pork', 'Pork', '猪肉', 'babi,猪,瘦肉,排骨,pork ribs', 'meat', 'fridge', 2],
  ['pork_belly', 'Pork belly', '五花肉', '三层肉,花肉', 'meat', 'fridge', 2],
  ['char_siu', 'Char siu', '叉烧', 'bbq pork,char siew', 'meat', 'fridge', 3],
  ['lap_cheong', 'Chinese sausage', '腊肠', 'lap cheong,lapcheong,腊肉', 'meat', 'fridge', 30],
  ['sausage', 'Sausages', '香肠', 'sosej,sausage,hotdog,热狗', 'meat', 'freezer', 60],
  ['luncheon_meat', 'Luncheon meat', '午餐肉', 'spam,luncheon', 'meat', 'pantry', 365],
  // Seafood
  ['prawn', 'Prawns', '虾', 'udang,shrimp,shrimps,prawn,大虾,鲜虾', 'seafood', 'fridge', 1],
  ['fish', 'Fish', '鱼', 'ikan,鱼肉,鱼片,ikan kembung,mackerel,tilapia,salmon,三文鱼,鲳鱼,pomfret', 'seafood', 'fridge', 1],
  ['squid', 'Squid', '苏东', 'sotong,鱿鱼,墨鱼', 'seafood', 'fridge', 1],
  ['clam', 'Clams', '啦啦', 'lala,kerang,cockles,蛤蜊,血蚶', 'seafood', 'fridge', 1, 1],
  ['crab', 'Crab', '螃蟹', 'ketam,蟹', 'seafood', 'fridge', 1, 1],
  ['fish_ball', 'Fish balls', '鱼丸', 'bebola ikan,fishball', 'seafood', 'fridge', 4],
  ['fish_cake', 'Fish cake', '鱼饼', 'kek ikan,fishcake', 'seafood', 'fridge', 4],
  ['anchovies', 'Anchovies (ikan bilis)', '江鱼仔', 'ikan bilis,anchovy,bilis,小鱼干', 'seafood', 'pantry', 90],
  ['dried_shrimp', 'Dried shrimp', '虾米', 'udang kering,hae bee', 'seafood', 'pantry', 90],
  ['salted_fish', 'Salted fish', '咸鱼', 'ikan masin', 'seafood', 'pantry', 180],
  // Eggs & dairy
  ['egg', 'Eggs', '鸡蛋', 'telur,egg,蛋', 'egg', 'fridge', 21],
  ['salted_egg', 'Salted eggs', '咸蛋', 'telur masin', 'egg', 'fridge', 30],
  ['milk', 'Milk', '牛奶', 'susu,fresh milk,鲜奶', 'egg', 'fridge', 7],
  ['butter', 'Butter', '牛油', 'mentega,黄油', 'egg', 'fridge', 60],
  ['cheese', 'Cheese', '芝士', 'keju,奶酪,cheddar,mozzarella', 'egg', 'fridge', 30],
  ['evaporated_milk', 'Evaporated milk', '淡奶', 'susu cair,ideal milk', 'egg', 'pantry', 365],
  ['condensed_milk', 'Condensed milk', '炼奶', 'susu pekat,炼乳', 'egg', 'pantry', 365],
  ['santan', 'Coconut milk (santan)', '椰浆', 'santan,coconut milk,椰奶', 'egg', 'fridge', 3],
  ['coconut', 'Grated coconut', '椰丝', 'kelapa parut,kelapa,椰肉,椰子', 'egg', 'fridge', 2],
  // Tofu
  ['tofu', 'Tofu', '豆腐', 'tauhu,beancurd,板豆腐,嫩豆腐', 'tofu', 'fridge', 4],
  ['tau_pok', 'Tofu puffs', '豆卜', 'tau pok,tofu puff,豆泡', 'tofu', 'fridge', 5],
  ['fucuk', 'Beancurd skin', '腐竹', 'fucuk,fuchuk,foo chuk,豆皮', 'tofu', 'pantry', 180],
  ['tempeh', 'Tempeh', '天贝', 'tempe', 'tofu', 'fridge', 5],
  // Vegetables & herbs
  ['onion', 'Onion', '洋葱', 'bawang besar,big onion,onions', 'veg', 'counter', 30],
  ['shallot', 'Shallots', '红葱头', 'bawang merah,shallot,小葱头,葱头', 'veg', 'counter', 30],
  ['garlic', 'Garlic', '蒜', 'bawang putih,蒜头,大蒜,蒜米', 'veg', 'counter', 60],
  ['ginger', 'Ginger', '姜', 'halia,生姜,老姜', 'veg', 'counter', 21],
  ['chili', 'Red chili', '辣椒', 'cili,cili merah,chilli,chillies,red chilli,红辣椒', 'veg', 'fridge', 7],
  ['bird_chili', 'Bird’s eye chili', '指天椒', 'cili padi,chili padi,小辣椒,cili api', 'veg', 'fridge', 7],
  ['dried_chili', 'Dried chili', '干辣椒', 'cili kering,cili boh,dried chilli,辣椒干', 'spice', 'spice', 180],
  ['spring_onion', 'Spring onion', '青葱', 'daun bawang,scallion,葱,葱花', 'veg', 'fridge', 5],
  ['coriander', 'Coriander', '芫荽', 'daun ketumbar,cilantro,香菜', 'veg', 'fridge', 5],
  ['lemongrass', 'Lemongrass', '香茅', 'serai', 'veg', 'fridge', 14],
  ['galangal', 'Galangal', '南姜', 'lengkuas,蓝姜', 'veg', 'fridge', 14, 1],
  ['turmeric', 'Fresh turmeric', '黄姜', 'kunyit hidup,turmeric root', 'veg', 'fridge', 14, 1],
  ['pandan', 'Pandan leaves', '班兰叶', 'daun pandan,香兰叶,pandan', 'veg', 'fridge', 5],
  ['curry_leaf', 'Curry leaves', '咖喱叶', 'daun kari,karuvapillai', 'veg', 'fridge', 7],
  ['lime_leaf', 'Kaffir lime leaves', '疯柑叶', 'daun limau purut,lime leaves,柠檬叶', 'veg', 'fridge', 14, 1],
  ['tomato', 'Tomatoes', '番茄', 'tomato,tomatoes,西红柿', 'veg', 'fridge', 7],
  ['potato', 'Potatoes', '马铃薯', 'kentang,potato,土豆', 'veg', 'counter', 30],
  ['sweet_potato', 'Sweet potato', '番薯', 'ubi keledek,keledek,地瓜,红薯', 'veg', 'counter', 21],
  ['carrot', 'Carrots', '红萝卜', 'lobak merah,carrot,胡萝卜', 'veg', 'fridge', 14],
  ['cabbage', 'Cabbage', '包菜', 'kubis,cabbage,高丽菜,椰菜', 'veg', 'fridge', 10],
  ['choy_sum', 'Choy sum', '菜心', 'sawi,sayur sawi,choy sum,菜芯', 'veg', 'fridge', 4],
  ['kailan', 'Kailan', '芥兰', 'kai lan,gai lan,芥蓝', 'veg', 'fridge', 4],
  ['bok_choy', 'Bok choy', '小白菜', 'pak choy,pak choi,白菜,青江菜', 'veg', 'fridge', 4],
  ['spinach', 'Spinach', '苋菜', 'bayam,菠菜,sayur manis,马尼菜', 'veg', 'fridge', 3],
  ['kangkung', 'Kangkung', '空心菜', 'kangkung,water spinach,蕹菜,通菜', 'veg', 'fridge', 2],
  ['long_bean', 'Long beans', '长豆', 'kacang panjang,豆角,四季豆', 'veg', 'fridge', 5],
  ['okra', 'Okra (lady’s fingers)', '羊角豆', 'bendi,ladies fingers,秋葵', 'veg', 'fridge', 4],
  ['brinjal', 'Brinjal', '茄子', 'terung,eggplant,aubergine', 'veg', 'fridge', 5],
  ['bean_sprout', 'Bean sprouts', '豆芽', 'taugeh,tauge,beansprout,芽菜', 'veg', 'fridge', 2],
  ['cucumber', 'Cucumber', '黄瓜', 'timun,青瓜', 'veg', 'fridge', 7],
  ['lettuce', 'Lettuce', '生菜', 'salad,daun salad', 'veg', 'fridge', 5],
  ['mushroom', 'Mushrooms', '蘑菇', 'cendawan,鲜香菇,金针菇,button mushroom,草菇', 'veg', 'fridge', 5],
  ['shiitake', 'Dried shiitake', '香菇', 'cendawan kering,冬菇,干香菇,花菇', 'dry', 'pantry', 180],
  ['broccoli', 'Broccoli', '西兰花', 'brokoli,花椰菜', 'veg', 'fridge', 5],
  ['corn', 'Corn', '玉米', 'jagung,sweet corn,粟米', 'veg', 'fridge', 4],
  ['pumpkin', 'Pumpkin', '南瓜', 'labu', 'veg', 'counter', 30],
  ['watercress', 'Watercress', '西洋菜', 'selada air', 'veg', 'fridge', 3],
  ['lotus_root', 'Lotus root', '莲藕', 'akar teratai,lotus', 'veg', 'fridge', 7],
  ['winter_melon', 'Winter melon', '冬瓜', 'kundur,labu kundur', 'veg', 'counter', 14],
  ['bitter_gourd', 'Bitter gourd', '苦瓜', 'peria', 'veg', 'fridge', 5],
  ['bell_pepper', 'Bell pepper', '灯笼椒', 'capsicum,彩椒,青椒', 'veg', 'fridge', 7],
  ['lime', 'Lime (limau kasturi)', '酸柑', 'limau,limau kasturi,calamansi,lime,柠檬,lemon', 'fruit', 'fridge', 14],
  ['banana', 'Bananas', '香蕉', 'pisang', 'fruit', 'counter', 5],
  // Rice, noodles & bread
  ['rice', 'Rice', '米', 'beras,白米,大米,nasi', 'carb', 'rice', 365],
  ['glutinous_rice', 'Glutinous rice', '糯米', 'pulut,beras pulut,sticky rice', 'carb', 'rice', 365],
  ['bread', 'Bread', '面包', 'roti,roti putih,吐司,toast,burger bun,汉堡包', 'carb', 'counter', 4],
  ['yellow_mee', 'Yellow noodles', '黄面', 'mee kuning,mee,油面,福建面', 'carb', 'fridge', 4],
  ['egg_noodle', 'Egg noodles (wantan mee)', '云吞面', 'mee wantan,wonton noodles,面条,蛋面,kolo mee,干捞面', 'carb', 'fridge', 4],
  ['kuey_teow', 'Kuey teow', '粿条', 'kway teow,flat rice noodles,河粉', 'carb', 'fridge', 2],
  ['bee_hoon', 'Rice vermicelli (bihun)', '米粉', 'bihun,bee hoon,mee hoon,米线', 'carb', 'pantry', 180],
  ['glass_noodle', 'Glass noodles (tang hoon)', '冬粉', 'tang hoon,sohun,粉丝', 'carb', 'pantry', 180],
  ['instant_noodle', 'Instant noodles', '快熟面', 'maggi,mee segera,方便面,泡面,maggie', 'carb', 'pantry', 180],
  ['pasta', 'Pasta', '意大利面', 'spaghetti,macaroni,penne,意面,通心粉', 'carb', 'pantry', 365],
  ['flour', 'Flour', '面粉', 'tepung,tepung gandum,plain flour,普通面粉', 'carb', 'pantry', 180],
  ['glutinous_flour', 'Glutinous rice flour', '糯米粉', 'tepung pulut', 'carb', 'pantry', 180],
  ['roti_canai', 'Frozen roti canai', '冷冻印度煎饼', 'roti canai,roti paratha,paratha,印度煎饼', 'carb', 'freezer', 60],
  ['oats', 'Oats', '燕麦', 'oat,oatmeal,麦片', 'carb', 'pantry', 180],
  ['sago', 'Sago pearls', '西米', 'sagu,sago', 'carb', 'pantry', 365],
  ['thosai_batter', 'Thosai batter', '多赛粉浆', 'tosai,dosa batter,thosai', 'carb', 'fridge', 3, 1],
  // Sauces
  ['soy_sauce', 'Soy sauce', '酱油', 'kicap,kicap cair,light soy,生抽,酱清', 'sauce', 'pantry', 365],
  ['dark_soy', 'Dark soy sauce', '老抽', 'kicap pekat,黑酱油,dark soy', 'sauce', 'pantry', 365],
  ['kicap_manis', 'Sweet soy (kicap manis)', '甜酱油', 'kicap manis,sweet soy,kecap manis', 'sauce', 'pantry', 365],
  ['oyster_sauce', 'Oyster sauce', '蚝油', 'sos tiram', 'sauce', 'fridge', 180],
  ['fish_sauce', 'Fish sauce', '鱼露', 'sos ikan,budu', 'sauce', 'pantry', 365],
  ['chili_paste', 'Chili paste (cili boh)', '辣椒糊', 'cili boh,sambal,chilli paste,参巴酱,叁巴酱', 'sauce', 'fridge', 60],
  ['chili_sauce', 'Chili sauce', '辣椒酱', 'sos cili,chilli sauce,甜辣酱', 'sauce', 'pantry', 180],
  ['tomato_sauce', 'Tomato sauce', '番茄酱', 'sos tomato,ketchup,茄汁', 'sauce', 'pantry', 180],
  ['sesame_oil', 'Sesame oil', '麻油', 'minyak bijan,香油', 'sauce', 'pantry', 365],
  ['vinegar', 'Vinegar', '醋', 'cuka,白醋', 'sauce', 'pantry', 365],
  ['mayonnaise', 'Mayonnaise', '美乃滋', 'mayo,沙拉酱', 'sauce', 'fridge', 60],
  ['taucu', 'Fermented soybean paste (taucu)', '豆酱', 'taucu,tau cheo,豆瓣酱,黄豆酱', 'sauce', 'pantry', 365, 1],
  ['hua_tiao', 'Chinese cooking wine', '花雕酒', '绍兴酒,米酒,shaoxing', 'sauce', 'pantry', 365],
  ['belacan', 'Belacan', '峇拉煎', 'belacan,shrimp paste,虾膏,马拉盏', 'sauce', 'pantry', 180],
  ['tamarind', 'Tamarind (asam jawa)', '亚参', 'asam jawa,asam,tamarind,酸子', 'sauce', 'pantry', 180],
  ['kaya', 'Kaya', '咖椰', 'kaya,咖椰酱', 'sauce', 'fridge', 14],
  // Spices & dry goods
  ['curry_powder', 'Curry powder', '咖喱粉', 'serbuk kari,rempah kari,meat curry powder,fish curry powder,咖喱', 'spice', 'spice', 365],
  ['chili_powder', 'Chili powder', '辣椒粉', 'serbuk cili,cili serbuk', 'spice', 'spice', 365],
  ['turmeric_powder', 'Turmeric powder', '黄姜粉', 'serbuk kunyit,kunyit', 'spice', 'spice', 365],
  ['star_anise', 'Star anise', '八角', 'bunga lawang', 'spice', 'spice', 365],
  ['cinnamon', 'Cinnamon', '肉桂', 'kayu manis,桂皮', 'spice', 'spice', 365],
  ['white_pepper', 'White pepper', '白胡椒粉', 'lada putih,胡椒粉,pepper', 'spice', 'spice', 365],
  ['black_pepper', 'Black pepper', '黑胡椒', 'lada hitam', 'spice', 'spice', 365],
  ['cornstarch', 'Corn flour', '生粉', 'tepung jagung,cornflour,玉米淀粉,薯粉', 'dry', 'pantry', 365],
  ['palm_sugar', 'Palm sugar (gula melaka)', '椰糖', 'gula melaka,gula merah,黑糖,红糖,brown sugar', 'dry', 'pantry', 365],
  ['peanut', 'Peanuts', '花生', 'kacang tanah,kacang', 'dry', 'pantry', 90],
  ['dhal', 'Dhal (lentils)', '扁豆', 'dal,dhal,lentils,kacang dal', 'dry', 'pantry', 365],
  ['red_bean', 'Red beans', '红豆', 'kacang merah,azuki', 'dry', 'pantry', 365],
  ['mung_bean', 'Mung beans', '绿豆', 'kacang hijau', 'dry', 'pantry', 365],
  ['bkt_herbs', 'Bak kut teh herbs', '肉骨茶包', 'bak kut teh,肉骨茶', 'dry', 'pantry', 365],
  ['black_bean', 'Fermented black beans', '豆豉', 'tausi,taucu hitam,black beans', 'dry', 'pantry', 365],
  ['chai_poh', 'Preserved radish (chai poh)', '菜脯', 'chai poh,lobak masin,菜甫', 'dry', 'pantry', 180],
  ['shrimp_paste', 'Prawn paste (har cheong)', '虾酱', 'har cheong,cincalok', 'sauce', 'fridge', 180, 1],
  ['black_vinegar', 'Black vinegar', '黑醋', 'cuka hitam', 'sauce', 'pantry', 365],
  ['seaweed', 'Dried seaweed', '紫菜', 'rumpai laut,nori', 'dry', 'pantry', 180],
  ['mee_sua', 'Mee sua', '面线', 'mee suah,misua', 'carb', 'pantry', 180],
  ['napa_cabbage', 'Napa cabbage', '大白菜', 'wombok,chinese cabbage,kobis cina,黄芽白,绍菜', 'veg', 'fridge', 10],
  ['sweet_potato_leaf', 'Sweet potato leaves', '番薯叶', 'pucuk ubi keledek,daun keledek,地瓜叶', 'veg', 'fridge', 2],
  ['yam', 'Yam (taro)', '芋头', 'taro,keladi,ubi keladi,芋', 'veg', 'counter', 14],
  ['century_egg', 'Century egg', '皮蛋', 'pidan,telur pitan,松花蛋', 'egg', 'pantry', 60],
  ['red_date', 'Red dates', '红枣', 'jujube,kurma merah,red date', 'dry', 'pantry', 180],
  ['goji', 'Goji berries', '枸杞', 'wolfberry,kei chi,杞子', 'dry', 'pantry', 180],
  ['pickled_mustard', 'Salted mustard greens', '咸菜', 'kiam chye,sayur asin,酸菜', 'veg', 'fridge', 30],
  ['fermented_tofu', 'Fermented bean curd', '腐乳', 'fu yu,tauhu masin,白腐乳', 'sauce', 'pantry', 180],
  ['nam_yu', 'Red fermented bean curd (nam yu)', '南乳', 'nam yu,red bean curd,红腐乳', 'sauce', 'pantry', 180],
  ['marmite', 'Marmite', '马麦酱', 'marmite,vegemite,妈蜜', 'sauce', 'pantry', 365],
  ['honey', 'Honey', '蜜糖', 'madu,蜂蜜', 'sauce', 'pantry', 365],
  ['tea', 'Tea', '茶', 'teh,tea dust,红茶,茶包', 'dry', 'pantry', 365],
  ['stock', 'Stock cube', '高汤块', 'kiub pati,stock cube,ikan bilis powder,鸡精,chicken stock,上汤', 'dry', 'pantry', 365],
  // Always at home (never counted as missing)
  ['salt', 'Salt', '盐', 'garam', 'spice', 'spice', 0],
  ['sugar', 'Sugar', '糖', 'gula,白糖,砂糖', 'dry', 'pantry', 0],
  ['oil', 'Cooking oil', '食用油', 'minyak,minyak masak,油,花生油', 'sauce', 'pantry', 0],
  ['water', 'Water', '水', 'air', 'dry', 'pantry', 0],
]

export const INGREDIENTS: Ingredient[] = ROWS.map(([id, en, zh, aka, cat, place, days, rare]) => ({
  id,
  en,
  zh,
  aka: aka ? aka.split(',').map((a) => a.trim().toLowerCase()) : [],
  cat,
  place,
  days,
  ...(rare ? { rare: true } : {}),
}))

export const ING = new Map(INGREDIENTS.map((i) => [i.id, i]))

/** Every kitchen has these: never "missing", never on a list. */
export const BASICS = new Set(['salt', 'sugar', 'oil', 'water'])

/** Ingredients that are pork (for "no pork"), beef and seafood. */
export const PORK = new Set(['pork', 'pork_belly', 'char_siu', 'lap_cheong'])
export const SEAFOOD = new Set(['prawn', 'fish', 'squid', 'clam', 'crab', 'fish_ball', 'fish_cake', 'anchovies', 'dried_shrimp', 'salted_fish', 'belacan', 'fish_sauce', 'oyster_sauce'])

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')

/** All names of every ingredient, longest first (so "鸡蛋" wins over "鸡" and "bean sprouts" over "bean"). */
const NAMES: { name: string; id: string }[] = INGREDIENTS.flatMap((i) => [i.en, i.zh, ...i.aka].map((n) => ({ name: norm(n), id: i.id })))
  .filter((n) => n.name.length > 0)
  .sort((a, b) => b.name.length - a.name.length)

/**
 * Which known ingredient a typed name is: "Taugeh" → bean_sprout, "鸡胸肉" → chicken, "2 eggs" → egg.
 * Exact names first, then the longest known name inside it. Null if we don't know it.
 */
export function matchIngredient(typed: string): string | null {
  const s = norm(typed)
  if (!s) return null
  const exact = NAMES.find((n) => n.name === s || n.name === s.replace(/s$/, ''))
  if (exact) return exact.id
  // A short Latin name must be a whole word ("egg" in "2 eggs", not "eggplant"); Chinese can sit anywhere.
  for (const n of NAMES) {
    if (/^[\x00-\x7f]+$/.test(n.name)) {
      if (n.name.length >= 3 && new RegExp(`(^|[^a-z])${n.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(e?s)?($|[^a-z])`).test(s)) return n.id
    } else if (s.includes(n.name)) {
      return n.id
    }
  }
  return null
}

/** An ingredient's name in the language shown. */
export function ingName(id: string, lang: 'en' | 'zh'): string {
  const i = ING.get(id)
  return i ? (lang === 'zh' ? i.zh : i.en) : id
}
