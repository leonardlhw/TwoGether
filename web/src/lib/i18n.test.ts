import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BG_LABELS } from '../features/more/AppearanceCard'
import { CARE, SPECIES } from '../features/pets/pets'
import { IDEAS } from '../features/plan/goalLogic'
import { PACKS, WORD_STICKERS } from '../features/chat/stickers'
import { ACCENTS } from './theme'
import { CATEGORIES, INCOME_CATEGORIES, SETTLE_UP } from './money'
import { zh } from './zh'
import { STYLES } from '../features/kitchen/dishes'
import { CATS, PLACES } from '../features/kitchen/ingredients'
import { AVOID_GROUPS } from '../features/kitchen/kitchenLogic'
import { THEME_LABELS } from '../features/chat/ChatTheme'
import { HABIT_IDEAS } from '../features/habits/habitLogic'
import { PET_LINES } from '../features/pets/FloatingPet'
import { WAKE_STEPS } from '../components/WakingUp'
import { QUICK_ADD } from '../features/shopping/ShoppingScreen'
import { CHECKIN_TEXTS } from '../features/us/CheckInCard'
import { FEELINGS, NEEDS, PEACE, PROMPTS, RULES } from '../features/makeup/makeupLogic'
import { ICONS } from './appIcon'
import { AFFIRMATIONS } from '../features/us/loveLogic'
import { BUCKET_CATEGORIES, DATE_IDEAS } from '../features/bucket/BucketScreen'
import { PRESETS } from '../features/chores/choresLogic'
import { SEARCH_LABELS } from '../features/search/SearchScreen'
import { BILL_IDEAS, RECURRING_WORDS, WEEK_PRESET_LABELS } from '../features/money/BillsCard'
import { QUICK_ACTION_LABELS } from '../features/us/QuickAdd'
import { PACKING_IDEAS } from '../features/trips/tripLogic'
import { RATING_LABELS, SLOTS } from '../features/meals/mealLogic'
import { WATER_MESSAGES } from '../features/body/bodyLogic'
import { STATUS_PRESETS } from '../features/status/statusLogic'
import { TIMELINE_WORDS } from '../features/timeline/timelineLogic'
import { REPEATS } from '../features/plan/todoLogic'
import { DAY_PRESETS, DAY_SHORT } from '../features/bucket/bucketDays'
import { US_SECTIONS } from '../features/us/usLayout'
import { MATCH_IDEAS, SEASONAL_IDEAS } from '../features/match/matchLogic'
import { MOOD_REASONS } from '../features/us/moods'
import { POOP_FEELS, POOP_TYPES } from '../features/body/bodyLogic'
import { AUTO_REASON_TEXTS, AUTO_TRIGGER_LABELS, OPEN_WHEN } from '../features/letters/LettersScreen'
import { ANSWERS, ASK_IDEAS } from '../features/asks/askLogic'
import { QUESTIONS } from '../features/question/questionLogic'
import { ZODIAC } from '../features/us/zodiac'
import { WINDOWS } from '../features/closer/closerLogic'
import { ACTIONS, LABELS as AVATAR_LABELS } from '../features/avatar/avatarLogic'
import { badges } from '../features/badges/badgeLogic'
import { WHENS } from '../features/food/foodPlanLogic'
import { ACTIONS as ASK_ACTIONS } from '../features/asks/askActions'
import { CARE_ACTIONS, FLOWS, NEEDS as CARE_NEEDS, RESTOCK, SYMPTOMS, TIPS } from '../features/body/careLogic'

/** Every file under src, except tests. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) && !name.endsWith('.test.ts') ? [path] : []
  })
}

describe('Chinese translations', () => {
  it("cover every t('...') text in the app", () => {
    const pattern = /\bt\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g
    const missing = new Set<string>()
    for (const file of sources(join(import.meta.dirname, '..'))) {
      for (const m of readFileSync(file, 'utf8').matchAll(pattern)) {
        const key = (m[1] ?? m[2]).replace(/\\(['"])/g, '$1')
        if (!(key in zh)) missing.add(key)
      }
    }
    expect([...missing]).toEqual([])
  })

  it('cover texts translated through a variable (categories and moods)', () => {
    const dynamic = [...STYLES.map((x) => x.label), ...PLACES.map((x) => x.label), ...CATS.map((x) => x.label), ...AVOID_GROUPS.map((x) => x.label), 'Not spicy', 'A little', 'Spicy', 'Very spicy', '3 days', '1 week', '2 weeks', '1 month', 'No date', 'Meat or fish', 'Vegetables', 'Soup', ...CATEGORIES, ...INCOME_CATEGORIES, SETTLE_UP, ...SPECIES.map((s) => s.value), ...CARE.map((c) => c.label), ...IDEAS.flatMap((i) => (i.unit ? [i.title, i.unit] : [i.title])), ...ACCENTS.map((a) => a.label), ...Object.values(BG_LABELS), ...PACKS.map((p) => p.label), ...WORD_STICKERS, ...THEME_LABELS, ...HABIT_IDEAS.flatMap((h) => [h.title, h.punishment, h.reward]), ...PET_LINES, ...WAKE_STEPS, ...QUICK_ADD, ...CHECKIN_TEXTS, ...FEELINGS, ...NEEDS, ...PEACE, ...RULES, ...PROMPTS.flatMap((p) => [p.label, p.text]), ...ICONS.map((i) => i.label), ...AFFIRMATIONS, ...BUCKET_CATEGORIES, ...DATE_IDEAS.map((i) => i.title), ...PRESETS.map((p) => p.title), ...SEARCH_LABELS, ...BILL_IDEAS, ...PACKING_IDEAS, ...SLOTS.map((x) => x.label), ...RATING_LABELS.filter(Boolean), ...WATER_MESSAGES, ...STATUS_PRESETS.map((p) => p.text), ...TIMELINE_WORDS, ...REPEATS.map((r) => r.label), ...DAY_PRESETS.map((p) => p.label), ...DAY_SHORT, ...US_SECTIONS.map((x) => x.label), ...MATCH_IDEAS.map((i) => i.title), ...SEASONAL_IDEAS.map((i) => i.title), ...MOOD_REASONS.map((r) => r.label), ...POOP_TYPES.map((x) => x.label), ...POOP_FEELS.map((x) => x.label), ...OPEN_WHEN, ...AUTO_TRIGGER_LABELS, ...AUTO_REASON_TEXTS, ...RECURRING_WORDS, ...WEEK_PRESET_LABELS, ...QUICK_ACTION_LABELS, ...ASK_IDEAS.flatMap((i) => [i.title, ...(i.food ? [i.food.what] : [])]), ...WHENS.map((w) => w.label), ...ASK_ACTIONS.map((a) => a.label), 'Pick when it started.', 'It can’t be in the future.', 'It overlaps another period.', 'The end can’t be before the start.', 'Low chance', 'Some chance', 'High chance', 'Missed', 'Today', 'Tomorrow', 'Coming up', 'Someday', 'What', 'Where (optional)', 'When', 'Day', 'Which meal', 'Edit plan', 'Plan it', ...ANSWERS.flatMap((a) => [a.label, a.speech]), 'The Yes Queen 👑', 'Strict boss 😤', 'Easy to convince 😌', 'Tough negotiator 🧐', ...QUESTIONS, ...ZODIAC.map((z) => z.name), ...WINDOWS.map((w) => w.label), ...ACTIONS.flatMap((a) => [a.label, a.sent]), ...SYMPTOMS.map((x) => x.label), ...FLOWS.map((x) => x.label), ...CARE_NEEDS.map((x) => x.label), ...CARE_ACTIONS.flatMap((x) => [x.label, x.sent]), ...RESTOCK, ...TIPS, ...Object.values(AVATAR_LABELS), ...badges({ me: 'a', partner: 'b', loveTaps: [], water: [], waterGoal: 1, meals: [], chat: [], answers: [], swipes: [], memories: [], bucket: [], todos: [], choreDones: [], sleeps: [], moments: [], makeups: [], trips: [], letters: [] }).flatMap((b) => [b.title, b.how, ...(b.howOne ? [b.howOne] : [])]), 'Love check-in', 'Chatting', 'Daily question', 'Water goal', 'Meal diary', '{n} days together!', 'Happy {n} year anniversary!', 'Happy birthday to you!', 'It’s {name}’s birthday!', 'Bubble tea 🧋', 'A massage 💆', 'Breakfast in bed 🥞', 'Movie of their choice 🎬', 'Dessert 🍰', 'Rough', 'Low', 'Okay', 'Good', 'Great']
    expect(dynamic.filter((k) => !(k in zh))).toEqual([])
  })
})
