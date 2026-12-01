import { useState, type ReactNode } from 'react'
import { PhotoViewer } from '../../components/PhotoViewer'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { getLang, t } from '../../lib/i18n'
import { celebrate, CountUp } from '../../lib/motion'
import { DEFAULT_BUDGET, formatMoney, type BudgetData, type ExpenseData } from '../../lib/money'
import { usePhotoUrl } from '../../lib/photos'
import type { MoodData, MoodLevel, Space } from '../../lib/types'
import type { PoopData, WaterData } from '../body/bodyLogic'
import type { BucketData } from '../bucket/BucketScreen'
import type { ChatData } from '../chat/ChatScreen'
import type { ChoreDoneData } from '../chores/choresLogic'
import type { MealData } from '../food/FoodScreen'
import type { MealLogData } from '../meals/mealLogic'
import type { MemoryData } from '../memories/MemoriesScreen'
import type { MomentData } from '../moments/momentsLogic'
import type { TodoData } from '../plan/todoLogic'
import type { Tab } from '../Shell'
import type { SleepData } from '../sleep/sleepLogic'
import type { TripData } from '../trips/tripLogic'
import type { LoveTapData } from '../us/loveLogic'
import { moodFor } from '../us/moods'
import { drawShareCard, shareImage } from './shareCard'
import { lastDayOf, monthRecap, previousMonth, shiftMonth, summaryLines, type MonthRecap } from './monthLogic'

/** "November" / "11月", with the year when asked. */
export function monthName(month: string, withYear = false): string {
  const [y, m] = month.split('-').map(Number)
  if (getLang() === 'zh') return `${withYear ? `${y}年` : ''}${m}月`
  const name = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('en', { month: 'long', timeZone: 'UTC' })
  return withYear ? `${name} ${y}` : name
}

const OPEN_KEY = 'twogether.recapMonth'

/** Open the recap at a given month (the Us card uses this). */
export function openRecapAt(month: string) {
  try {
    sessionStorage.setItem(OPEN_KEY, month)
  } catch {
    // opens at last month
  }
}

/** Our month together: what we did, ate, said and shared, one month at a time. */
export function MonthRecapScreen({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const today = todayISO()
  const thisMonth = today.slice(0, 7)
  const [month, setMonth] = useState(() => {
    try {
      const m = sessionStorage.getItem(OPEN_KEY)
      sessionStorage.removeItem(OPEN_KEY)
      if (m && /^\d{4}-\d{2}$/.test(m) && m <= thisMonth) return m
    } catch {
      // fall through
    }
    return previousMonth(today)
  })

  const sources = {
    chat: useItems<ChatData>('chat'),
    moments: useItems<MomentData>('moment'),
    memories: useItems<MemoryData>('memory'),
    meals: useItems<MealLogData>('meal_log'),
    wheelMeals: useItems<MealData>('meal'),
    expenses: useItems<ExpenseData>('expense'),
    todos: useItems<TodoData>('todo'),
    bucket: useItems<BucketData>('bucket'),
    trips: useItems<TripData>('trip'),
    choreDones: useItems<ChoreDoneData>('chore_done'),
    water: useItems<WaterData>('water'),
    poops: useItems<PoopData>('poop'),
    sleeps: useItems<SleepData>('sleep'),
    moods: useItems<MoodData>('mood'),
    loveTaps: useItems<LoveTapData>('love_tap'),
  }
  const budgets = useItems<BudgetData>('budget')
  const currency = budgets.data?.[0]?.data.currency || DEFAULT_BUDGET.currency
  const money = (c: number) => formatMoney(Math.round(c), currency)
  const loaded = Object.values(sources).every((s) => s.data)

  const recap = loaded
    ? monthRecap(
        {
          members: space.members.map((m) => m.id),
          startDate: space.startDate,
          ...(Object.fromEntries(Object.entries(sources).map(([k, v]) => [k, v.data ?? []])) as unknown as Omit<Parameters<typeof monthRecap>[0], 'members' | 'startDate'>),
        },
        month,
      )
    : null

  return (
    <div className="stack month-recap">
      <section className="card meal-day">
        <div className="meal-day-nav">
          <button className="icon-button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label={t('Previous month')}>
            ‹
          </button>
          <div className="meal-day-title">
            <strong>{monthName(month, true)}</strong>
            <span className="muted small">{month === thisMonth ? t('So far this month') : t('Our month together')}</span>
          </div>
          <button className="icon-button" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= thisMonth} aria-label={t('Next month')}>
            ›
          </button>
        </div>
      </section>
      {!recap ? (
        <section className="card">
          <p className="muted">{t('Gathering our month…')}</p>
        </section>
      ) : recap.empty ? (
        <section className="card empty-state">
          <span className="empty-emoji" aria-hidden>
            🗓️
          </span>
          <p className="muted">{t('Nothing recorded this month yet.')}</p>
        </section>
      ) : (
        <Recap key={month} recap={recap} space={space} money={money} goTo={goTo} isCurrent={month === thisMonth} />
      )}
    </div>
  )
}

function Slide({ emoji, title, tone, children }: { emoji: string; title: string; tone: string; children: ReactNode }) {
  return (
    <section className={`card recap-slide tone-${tone}`}>
      <h2>
        <span aria-hidden>{emoji}</span> {title}
      </h2>
      {children}
    </section>
  )
}

function Big({ value, label, format }: { value: number; label: string; format?: (n: number) => string }) {
  return (
    <div className="recap-big">
      <strong>
        <CountUp value={value} format={format} />
      </strong>
      <span>{label}</span>
    </div>
  )
}

function Recap(props: { recap: MonthRecap; space: Space; money: (c: number) => string; goTo: (tab: Tab) => void; isCurrent: boolean }) {
  const { recap: r, space, money, goTo } = props
  const memoriesItems = useItems<MemoryData>('memory')
  const [viewing, setViewing] = useState<number | null>(null)
  const { busy, error, run } = useSubmit()
  const people = [...space.members].sort((a) => (a.id === space.me ? -1 : 1))
  const name = (id: string) => (id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? ''))
  const title = t('Our {month} 💕', { month: monthName(r.month, true) })
  const saved = (memoriesItems.data ?? []).find((m) => m.data.recap === r.month || m.data.title === title)
  const choreWinner = people.length === 2 && r.people[people[0].id].chorePoints !== r.people[people[1].id].chorePoints
    ? [...people].sort((a, b) => r.people[b.id].chorePoints - r.people[a.id].chorePoints)[0]
    : null

  async function save(el: Element) {
    const note = summaryLines(r, money, t).join('\n')
    const data: MemoryData = { title, date: lastDayOf(r.month), place: '', note, photoIds: r.photos.slice(0, 10), recap: r.month }
    // Already saved: refresh the numbers and add new photos, but keep a title or place I changed in Memories.
    const next: MemoryData = saved
      ? { ...saved.data, note: data.note, recap: r.month, photoIds: [...new Set([...saved.data.photoIds, ...data.photoIds])].slice(0, 10) }
      : data
    if (await run(() => (saved ? api.updateItem(saved.id, next) : api.addItem('memory', data)))) {
      celebrate(['📸', '💕', '✨'], el, 18)
      memoriesItems.reload()
    }
  }

  const [sharing, setSharing] = useState(false)
  const [shareError, setShareError] = useState<string | null>(null)
  async function sharePicture() {
    setSharing(true)
    setShareError(null)
    try {
      const blob = await drawShareCard({
        title,
        days: r.daysTogether ? t('{n} days together', { n: r.daysTogether.toLocaleString() }) : null,
        lines: summaryLines(r, money, t).filter((l) => !l.startsWith('💕')),
        photoIds: r.photos,
        footer: 'TwoGether 💞',
      })
      await shareImage(blob, `twogether-${r.month}.png`)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setShareError(t('Couldn’t make the picture. Please try again.'))
    } finally {
      setSharing(false)
    }
  }

  return (
    <>
      <section className="card recap-hero">
        <p className="eyebrow">{props.isCurrent ? t('So far this month') : t('Our month together')}</p>
        <h2 className="recap-title">{monthName(r.month)}</h2>
        {r.daysTogether !== null && (
          <p className="recap-days">
            <strong>
              <CountUp value={r.daysTogether} />
            </strong>{' '}
            {t('days together')}
          </p>
        )}
        {r.photos.length > 0 && (
          <div className={`recap-collage n${Math.min(r.photos.length, 9)}`}>
            {r.photos.slice(0, 9).map((id, i) => (
              <CollagePhoto key={id} id={id} onOpen={() => setViewing(i)} />
            ))}
          </div>
        )}
        {r.loveDays > 0 && <p className="recap-love">❤️ {t('We checked in with love on {n} days', { n: r.loveDays })}</p>}
      </section>

      {r.messages > 0 && (
        <Slide emoji="💬" title={t('We talked')} tone="rose">
          <Big value={r.messages} label={t('messages')} />
          <div className="recap-versus">
            {people.map((p) => (
              <div key={p.id}>
                <span>{name(p.id)}</span>
                <div className="recap-bar">
                  <span style={{ width: `${(r.people[p.id].messages / Math.max(1, r.messages)) * 100}%` }} />
                </div>
                <strong>{r.people[p.id].messages}</strong>
              </div>
            ))}
          </div>
          <p className="muted small">
            {[
              r.voiceNotes ? t('🎤 {n} voice notes', { n: r.voiceNotes }) : '',
              r.photosShared ? t('📷 {n} photos', { n: r.photosShared }) : '',
              r.moments ? t('📸 {n} moments', { n: r.moments }) : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {r.topEmojis.length > 0 && (
            <p className="recap-emojis">
              <span className="muted small">{t('Our most-used emoji')}</span> <span aria-hidden>{r.topEmojis.join(' ')}</span>
            </p>
          )}
        </Slide>
      )}

      {(r.meals.logged > 0 || r.meals.topPlaces.length > 0) && (
        <Slide emoji="🍽️" title={t('We ate')} tone="peach">
          <div className="recap-pair">
            <Big value={r.meals.logged} label={t('meals logged')} />
            <Big value={r.meals.together} label={t('together 💕')} />
          </div>
          {r.meals.topDishes.length > 0 && (
            <>
              <p className="recap-sub">{t('Most eaten')}</p>
              <ol className="recap-rank">
                {r.meals.topDishes.map((d) => (
                  <li key={d.text}>
                    <span>{d.text}</span>
                    <span className="muted small">×{d.count}</span>
                  </li>
                ))}
              </ol>
            </>
          )}
          {r.meals.topPlaces.length > 0 && (
            <>
              <p className="recap-sub">{t('Favourite places')}</p>
              <div className="chips">
                {r.meals.topPlaces.map((p) => (
                  <span key={p.text} className="chip">
                    📍 {p.text}
                  </span>
                ))}
              </div>
            </>
          )}
          {r.meals.loved.length > 0 && <p className="muted small recap-loved">😋 {t('Loved: {list}', { list: r.meals.loved.join(', ') })}</p>}
        </Slide>
      )}

      {(r.memories.length > 0 || r.trips.length > 0 || r.bucketDone.length > 0) && (
        <Slide emoji="✨" title={t('We made memories')} tone="lilac">
          <ul className="recap-list">
            {r.trips.map((x) => (
              <li key={`t${x.name}`}>
                <span aria-hidden>{x.emoji || '✈️'}</span> {x.name}
              </li>
            ))}
            {r.memories.map((m) => (
              <li key={m.id}>
                <button className="link-button" onClick={() => goTo('memories')}>
                  📸 {m.title}
                </button>
              </li>
            ))}
            {r.bucketDone.map((b) => (
              <li key={`b${b.title}`}>
                <span aria-hidden>{b.emoji || '🪣'}</span> {b.title} <span className="muted small">✓ {t('bucket list')}</span>
              </li>
            ))}
          </ul>
        </Slide>
      )}

      {(r.spent > 0 || r.todosDone > 0 || choreWinner) && (
        <Slide emoji="🏡" title={t('Life together')} tone="mint">
          <div className="recap-pair">
            {r.spent > 0 && <Big value={r.spent} label={t('spent together')} format={(n) => money(n)} />}
            {r.todosDone > 0 && <Big value={r.todosDone} label={t('to-dos done')} />}
          </div>
          {r.topCategory && <p className="muted small">{t('Most went on {category} ({amount})', { category: t(r.topCategory.category), amount: money(r.topCategory.amount) })}</p>}
          {choreWinner && (
            <p className="recap-crown">
              👑 {t('Chore champion: {name} ({n} points)', { name: name(choreWinner.id), n: r.people[choreWinner.id].chorePoints })}
            </p>
          )}
        </Slide>
      )}

      <Slide emoji="🌿" title={t('Taking care of us')} tone="sky">
        <table className="recap-table">
          <thead>
            <tr>
              <th />
              {people.map((p) => (
                <th key={p.id}>{name(p.id)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">💧 {t('Water')}</th>
              {people.map((p) => (
                <td key={p.id}>{r.people[p.id].waterLitres ? `${r.people[p.id].waterLitres.toFixed(1)} L` : '–'}</td>
              ))}
            </tr>
            <tr>
              <th scope="row">😴 {t('Sleep')}</th>
              {people.map((p) => {
                const h = r.people[p.id].sleepHours
                return <td key={p.id}>{h === null ? '–' : `${h.toFixed(1)} h`}</td>
              })}
            </tr>
            <tr>
              <th scope="row">💩 {t('Poops')}</th>
              {people.map((p) => (
                <td key={p.id}>{r.people[p.id].poops || '–'}</td>
              ))}
            </tr>
            <tr>
              <th scope="row">😊 {t('Mood')}</th>
              {people.map((p) => {
                const m = r.people[p.id].mood
                return <td key={p.id}>{m === null ? '–' : moodFor(Math.round(m) as MoodLevel).face}</td>
              })}
            </tr>
          </tbody>
        </table>
      </Slide>

      <section className="card recap-save">
        <p className="muted small">
          {saved ? t('Saved in Memories. Save again to update it.') : t('Keep this month in our Memories, with its photos and highlights.')}
        </p>
        <button className="button primary" onClick={(e) => save(e.currentTarget)} disabled={busy}>
          {saved ? `✓ ${t('Update the memory')}` : `💾 ${t('Save as a memory')}`}
        </button>
        <button className="button" onClick={() => void sharePicture()} disabled={sharing}>
          {sharing ? t('Making the picture…') : `📤 ${t('Share as a picture')}`}
        </button>
        {error && <p className="error">{error}</p>}
        {shareError && <p className="error">{shareError}</p>}
      </section>

      {viewing !== null && <PhotoViewer photoIds={r.photos.slice(0, 9)} start={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}

function CollagePhoto({ id, onOpen }: { id: string; onOpen: () => void }) {
  const url = usePhotoUrl(id)
  return (
    <button className="recap-photo" onClick={onOpen} aria-label={t('Open photo')}>
      {url ? <img src={url} alt="" /> : <span className="album-loading" />}
    </button>
  )
}

const SEEN_KEY = 'twogether.monthRecapSeen'

/** First week of a new month, on Us: "Our November together is ready". */
export function MonthRecapBanner({ goTo }: { goTo: (tab: Tab) => void }) {
  const today = todayISO()
  const month = previousMonth(today)
  const [hidden, setHidden] = useState(() => {
    try {
      return Number(today.slice(8)) > 7 || localStorage.getItem(SEEN_KEY) === month
    } catch {
      return Number(today.slice(8)) > 7
    }
  })
  if (hidden) return null
  const close = () => {
    try {
      localStorage.setItem(SEEN_KEY, month)
    } catch {
      // shows again next time
    }
    setHidden(true)
  }
  return (
    <section className="card recap-banner">
      <button
        className="recap-banner-open"
        onClick={() => {
          openRecapAt(month)
          goTo('recap')
        }}
      >
        <span className="recap-banner-gift" aria-hidden>
          🎁
        </span>
        <span>
          <strong>{t('Our {month} together is ready', { month: monthName(month) })}</strong>
          <span className="muted small">{t('Everything we did, ate and shared. Tap to look back 💕')}</span>
        </span>
      </button>
      <button className="icon-button" onClick={close} aria-label={t('Close')}>
        ×
      </button>
    </section>
  )
}
