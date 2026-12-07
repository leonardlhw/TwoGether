import { DistanceCard, WhereWhen } from './WhereWhen'
import { removeWithUndo } from '../../lib/toast'
import { Fragment, useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { showToast } from '../../lib/toast'
import { Sheet } from '../../components/Sheet'
import { myPrefs, savePrefs, type PrefsData } from '../../lib/prefs'
import { move, resolveLayout, US_SECTIONS, type UsLayout } from './usLayout'
import { PartnerMoodAlert, partnerFeelsBad } from './PartnerMoodAlert'
import { FlipNumber } from '../../components/FlipNumber'
import { UsSky } from './UsSky'
import { Field } from '../../components/Field'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { daysBetween, daysLeftLabel, formatDate, formatLongDate, timeAgo, todayISO } from '../../lib/dates'
import { goalOf, waterOn, type BodyGoalData, type WaterData } from '../body/bodyLogic'
import { toBuy, type ShoppingData } from '../shopping/ShoppingScreen'
import { openTalk, type MakeupData } from '../makeup/makeupLogic'
import { bucketCounts, type BucketData } from '../bucket/BucketScreen'
import { choreStatus, weekPoints, weekStart, type ChoreData, type ChoreDoneData } from '../chores/choresLogic'
import { asleepNow, type SleepData } from '../sleep/sleepLogic'
import { cycleInfo, tracksPeriod, type PeriodData } from '../body/periodLogic'
import { nextOccasion } from '../wishes/WishesScreen'
import { jarState, type HabitData, type SlipData } from '../habits/habitLogic'
import { useItems } from '../../lib/hooks'
import type { CountdownData, Item, Member, MoodData, MoodLevel, NudgeData, Space } from '../../lib/types'
import { InviteExpiry } from '../more/InviteExpiry'
import { upcomingDates } from '../../lib/upcoming'
import type { MealData } from '../food/FoodScreen'
import type { PetData } from '../pets/pets'
import type { TripData } from '../trips/tripLogic'
import { unopenedLetters, type LetterData } from '../letters/LettersScreen'
import { MemoryCard, onThisDay, yearsAgo, type MemoryData } from '../memories/MemoriesScreen'
import type { Tab } from '../Shell'
import { celebrateMood } from './MoodBurst'
import { MoodTimeline } from './MoodTimeline'
import { OnThisDayPhotos } from './OnThisDay'
import { waitingForMe, type AskData } from '../asks/askLogic'
import { RecapCard } from './RecapCard'
import { StatusCard } from '../status/StatusCard'
import { TimelineCard } from '../timeline/TimelineCard'
import { LiveTouchCard } from '../touch/LiveTouch'
import { CloserCard } from '../closer/CloserCard'
import { StreaksCard } from '../badges/BadgesScreen'
import { QuestionCard } from '../question/QuestionCard'
import { MonthRecapBanner, monthName } from '../recap/MonthRecapScreen'
import { previousMonth } from '../recap/monthLogic'
import { TodayCard } from './TodayCard'
import { NowCard } from './NowCard'
import { MilestoneCelebration, NextMilestone } from './MilestoneCelebration'
import { MonthsaryCard } from './MonthsaryCard'
import { QuickAdd } from './QuickAdd'
import { LoveCheckIn } from './LoveCheckIn'
import { MomentsBar } from '../moments/MomentsBar'
import { onOpenMyMood } from './moodEvents'
import { CheckInCard } from './CheckInCard'
import { latestMood, moodDays, moodFor, MOOD_REASONS, MOODS, quickReplies, reasonOf, topReasons } from './moods'
import { t } from '../../lib/i18n'

export function UsScreen({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const today = todayISO()
  const me = space.members.find((m) => m.id === space.me)!
  const partner = space.members.find((m) => m.id !== space.me) ?? null
  const moods = useItems<MoodData>('mood', 60)
  const nudges = useItems<NudgeData>('nudge', 10)
  const meals = useItems<MealData>('meal', 5)
  const tonight = meals.data?.find((m) => m.data.date === today) ?? null

  const prefs = useItems<PrefsData>('prefs')
  const myPrefItem = myPrefs(prefs.data, space.me)
  const layout = resolveLayout(myPrefItem?.data.usLayout)
  const [customising, setCustomising] = useState(false)
  const partnerLatest = partner ? latestMood(moods.data, partner.id) : null
  const sleeps = useItems<SleepData>('sleep')
  const partnerAsleep = partner ? !!asleepNow([...(sleeps.data ?? [])].reverse(), partner.id) : false

  const sections: Record<string, React.ReactNode> = {
    now: <NowCard space={space} goTo={goTo} />,
    status: partner && <StatusCard space={space} />,
    together: <TogetherCard space={space} today={today} goTo={goTo} />,
    today: <TodayCard space={space} goTo={goTo} />,
    // Our moods now show as notes on the moments row; this keeps the history.
    mood: <MoodHistory space={space} moods={moods.data} />,
    timeline: <TimelineCard space={space} goTo={goTo} />,
    closer: partner && <CloserCard space={space} />,
    touch: partner && <LiveTouchCard space={space} />,
    streaks: <StreaksCard space={space} goTo={goTo} />,
    question: partner && <QuestionCard space={space} goTo={goTo} compact />,
    shortcuts: <Shortcuts space={space} today={today} goTo={goTo} />,
    tonight: (
      <section className="card tonight-card">
        <div>
          <p className="eyebrow">{t('Tonight we eat')}</p>
          <p className="tonight-name">{tonight ? tonight.data.name : t('Not decided yet')}</p>
        </div>
        <button className={tonight ? 'button small' : 'button primary small'} onClick={() => goTo('food')}>
          {tonight ? t('Change') : t('Spin 🎡')}
        </button>
      </section>
    ),
    checkin: partner && <CheckInCard space={space} />,
    upcoming: <UpcomingCard space={space} today={today} goTo={goTo} />,
    recap: <RecapCard space={space} />,
  }

  return (
    <>
      <UsSky
        partnerAsleep={partnerAsleep}
        people={[...space.members].sort((a) => (a.id === space.me ? -1 : 1)).map((m) => ({ name: m.id === space.me ? t('Me') : m.displayName, birthday: m.birthday }))}
      />
      <MomentsBar
        space={space}
        goTo={goTo}
        note={(p) => <MoodNote member={p} mine={p.id === space.me} latest={latestMood(moods.data, p.id)} onSaved={moods.reload} />}
        under={(p) => <WhereWhen space={space} member={p} />}
      />
      <DistanceCard space={space} />
      {partner && <PartnerMoodAlert partner={partner} latest={partnerLatest} goTo={goTo} />}
      {partner && <NudgeBanner nudges={nudges.data} me={me} partner={partner} />}
      <MonthRecapBanner goTo={goTo} />
      <MonthsaryCard space={space} today={today} />
      {!partner && space.inviteCode && <InviteCard code={space.inviteCode} space={space} />}
      {layout.order
        .filter((id) => !layout.hidden.includes(id))
        .map((id) => (
          <Fragment key={id}>{sections[id]}</Fragment>
        ))}
      <button className="button customise-us" onClick={() => setCustomising(true)}>
        ✏️ {t('Customise Us')}
      </button>
      <MilestoneCelebration space={space} />
      <QuickAdd space={space} goTo={goTo} />
      {customising && (
        <CustomiseSheet
          layout={layout}
          onChange={(next) =>
            savePrefs(myPrefItem, { tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...myPrefItem?.data, usLayout: next })
              .then(prefs.reload)
              .catch(() => showToast(t('Couldn’t save. Please try again.')))
          }
          onClose={() => setCustomising(false)}
        />
      )}
    </>
  )
}

/** Hide, show and reorder the cards on Us (saved to my account). */
function CustomiseSheet({ layout, onChange, onClose }: { layout: UsLayout; onChange: (l: UsLayout) => void; onClose: () => void }) {
  // Changes stay here until Save; closing without saving throws them away.
  const [draft, setDraft] = useState(layout)
  const update = setDraft
  const changed = JSON.stringify(draft) !== JSON.stringify(layout)
  return (
    <Sheet title={`✏️ ${t('Customise Us')}`} onClose={onClose} dirty={changed}>
      <p className="muted small">{t('Show only what you use, in the order you like. Everything stays in its own screen.')}</p>
      <ul className="customise-list">
        {draft.order.map((id, i) => {
          const s = US_SECTIONS.find((x) => x.id === id)!
          const shown = !draft.hidden.includes(id)
          return (
            <li key={id} className={shown ? '' : 'off'}>
              <label className="customise-toggle">
                <input
                  type="checkbox"
                  checked={shown}
                  onChange={() => update({ ...draft, hidden: shown ? [...draft.hidden, id] : draft.hidden.filter((h) => h !== id) })}
                />
                <span aria-hidden>{s.emoji}</span> {t(s.label)}
              </label>
              <button className="icon-button" onClick={() => update({ ...draft, order: move(draft.order, id, -1) })} disabled={i === 0} aria-label={t('Move up')}>
                ↑
              </button>
              <button className="icon-button" onClick={() => update({ ...draft, order: move(draft.order, id, 1) })} disabled={i === draft.order.length - 1} aria-label={t('Move down')}>
                ↓
              </button>
            </li>
          )
        })}
      </ul>
      <div className="form">
        <button className="button" onClick={() => update(resolveLayout(null))}>
          ↺ {t('Back to the default')}
        </button>
        <button
          className="button primary"
          onClick={() => {
            onChange(draft)
            onClose()
          }}
          disabled={!changed}
        >
          {t('Save')}
        </button>
      </div>
    </Sheet>
  )
}

function TogetherCard({ space, today, goTo }: { space: Space; today: string; goTo: (tab: Tab) => void }) {
  if (!space.startDate) {
    return (
      <section className="card hero">
        <p className="muted">{t('When did you two get together?')}</p>
        <button className="button" onClick={() => goTo('more')}>
          {t('Add the date')}
        </button>
        <LoveCheckIn space={space} />
      </section>
    )
  }
  const days = daysBetween(space.startDate, today)
  return (
    <section className="card hero">
      {days > 0 ? (
        <>
          <p className="big-number">
            <FlipNumber value={days} />
          </p>
          <p className="hero-label">
            <span className="heartbeat" aria-hidden>
              ❤️
            </span>{' '}
            {t('days together')}
          </p>
        </>
      ) : (
        <p className="hero-label">{days === 0 ? t('Day one together') : t('Our story starts soon')}</p>
      )}
      <p className="muted small">{t('since {date}', { date: formatLongDate(space.startDate) })}</p>
      <NextMilestone startDate={space.startDate} />
      <LoveCheckIn space={space} />
    </section>
  )
}

function formatInvite(code: string) {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code
}

function InviteCard({ code, space }: { code: string; space: Space }) {
  const [copied, setCopied] = useState(false)
  const pretty = formatInvite(code)
  const message = t('Join me on TwoGether: open {url}, choose "Join my partner" and enter {code}', { url: location.origin, code: pretty })

  async function copy() {
    try {
      await navigator.clipboard.writeText(pretty)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard needs https; the code is on screen to copy by hand.
    }
  }

  return (
    <section className="card invite">
      <h2>{t('Invite your partner')}</h2>
      <p className="muted">{t('Send them this code. They open TwoGether, choose "Join my partner" and enter it. After they join, nobody else can.')}</p>
      <p className="invite-code">{pretty}</p>
      <div className="row">
        <button className="button" onClick={copy}>
          {copied ? t('Copied') : t('Copy code')}
        </button>
        {'share' in navigator && (
          <button className="button primary" onClick={() => navigator.share({ text: message }).catch(() => {})}>
            {t('Share')}
          </button>
        )}
      </div>
      <InviteExpiry space={space} />
    </section>
  )
}

const SEEN_KEY = 'twogether.nudgeSeen'

function NudgeBanner({ nudges, me, partner }: { nudges: Item<NudgeData>[] | null; me: Member; partner: Member }) {
  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem(SEEN_KEY)
    } catch {
      return null
    }
  })
  const latest = nudges?.find((n) => n.data.to === me.id && n.owner === partner.id)
  const fresh = latest && Date.now() - new Date(latest.createdAt).getTime() < 48 * 3_600_000
  if (!latest || !fresh || latest.id === seen) return null

  function dismiss() {
    setSeen(latest!.id)
    try {
      localStorage.setItem(SEEN_KEY, latest!.id)
    } catch {
      // not important
    }
  }

  return (
    <section className="card nudge" role="status">
      <p>
        <strong>{partner.displayName}:</strong> {latest.data.text}
        <span className="muted small"> · {timeAgo(latest.createdAt)}</span>
      </p>
      <button className="icon-button" onClick={dismiss} aria-label={t('Dismiss')}>
        ×
      </button>
    </section>
  )
}

/** Set or change my mood (in a sheet from my note bubble). Starts from my latest one, so changing one thing keeps the rest. */
function MoodForm({ latest, onSaved, onCancel }: { latest: Item<MoodData> | null; onSaved: () => void; onCancel: () => void }) {
  const fresh = latest && Date.now() - new Date(latest.createdAt).getTime() < NOTE_MS ? latest : null
  const [level, setLevel] = useState<MoodLevel | null>(fresh?.data.level ?? null)
  const [note, setNote] = useState(fresh?.data.note ?? '')
  const [reasons, setReasons] = useState<string[]>(fresh?.data.reasons ?? [])
  const [isPrivate, setIsPrivate] = useState(fresh?.visibility === 'private')
  const { busy, error, run } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!level) return
    const data: MoodData = { level, ...(note.trim() ? { note: note.trim() } : {}), ...(reasons.length ? { reasons } : {}) }
    let saved: Item<MoodData> | null = null
    const ok = await run(async () => {
      saved = await api.addItem<MoodData>('mood', data, isPrivate ? 'private' : 'shared')
    })
    if (ok && saved) celebrateMood(saved)
    if (ok) onSaved()
  }

  return (
    <form onSubmit={save} className="mood-form">
      <div className="faces" role="radiogroup" aria-label={t('Mood')}>
        {MOODS.map((m) => (
          <button type="button" key={m.level} role="radio" aria-checked={level === m.level} aria-label={t(m.label)} title={t(m.label)} onClick={() => setLevel(m.level)}>
            {m.face}
          </button>
        ))}
      </div>
      {level && (
        <>
          <p className="muted small mood-reasons-label">{t('Because of… (optional)')}</p>
          <div className="chips mood-reasons">
            {MOOD_REASONS.map((r) => {
              const on = reasons.includes(r.key)
              return (
                <button
                  type="button"
                  key={r.key}
                  className={on ? 'chip selected' : 'chip'}
                  aria-pressed={on}
                  onClick={() => setReasons((list) => (on ? list.filter((x) => x !== r.key) : [...list, r.key]))}
                >
                  {r.emoji} {t(r.label)}
                </button>
              )
            })}
          </div>
          <Field label={t('Your note (optional)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder={t('Long day at work')} hint={t('Shows in a bubble above your circle for 24 hours.')} />
          <label className="check">
            <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
            {t('Only me')}
          </label>
          {error && <p className="error">{error}</p>}
          <div className="form-actions">
            <button className="button primary" disabled={busy}>
              {busy ? t('Saving…') : t('Save: {mood}', { mood: t(moodFor(level).label) })}
            </button>
            <button type="button" className="button" onClick={onCancel}>
              {t('Cancel')}
            </button>
          </div>
        </>
      )}
    </form>
  )
}

/** A note lasts like on Instagram: 24 hours. */
const NOTE_MS = 24 * 3_600_000

/**
 * Our moods as Instagram-style notes: a little bubble above each circle on the moments row, with
 * the face and a few words. Mine opens "how are you feeling?"; my partner's shows the rest and quick replies.
 */
function MoodNote({ member, mine, latest, onSaved }: { member: Member; mine: boolean; latest: Item<MoodData> | null; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  // "How I'm feeling today" in Do now opens my form too.
  useEffect(() => (mine ? onOpenMyMood(() => setOpen(true)) : undefined), [mine])
  const fresh = latest && Date.now() - new Date(latest.createdAt).getTime() < NOTE_MS ? latest : null
  if (!fresh && !mine) return null
  const m = fresh ? moodFor(fresh.data.level) : null
  const why = (fresh?.data.reasons ?? []).map(reasonOf).filter(Boolean).map((r) => `${r!.emoji} ${t(r!.label)}`).join(' ')
  const text = fresh ? fresh.data.note || why || t(m!.label) : t('How are you?')
  return (
    <>
      <button
        // My partner feeling low: the bubble stands out a little, like the old card did.
        className={['mood-note-bubble', !fresh && 'empty', !mine && partnerFeelsBad(fresh) && 'low'].filter(Boolean).join(' ')}
        onClick={() => setOpen(true)}
        aria-label={mine ? t('How are you feeling?') : t('{name} feels {mood}', { name: member.displayName, mood: m ? t(m.label) : '' })}
      >
        {m && (
          <span className="mnb-face" aria-hidden>
            {m.face}
          </span>
        )}
        <span className="mnb-text">
          {fresh?.visibility === 'private' && '🔒 '}
          {text}
        </span>
      </button>
      {/* Drawn at the top of the page: inside the moments row it was clipped, and cards below covered it. */}
      {open &&
        createPortal(
        <Sheet title={mine ? t('How are you feeling?') : t('{name}’s mood', { name: member.displayName })} onClose={() => setOpen(false)}>
          {mine ? (
            <MoodForm
              latest={latest}
              onCancel={() => setOpen(false)}
              onSaved={() => {
                setOpen(false)
                onSaved()
              }}
            />
          ) : (
            <PartnerMood partner={member} latest={fresh} />
          )}
        </Sheet>,
          document.body,
        )}
    </>
  )
}

function PartnerMood({ partner, latest }: { partner: Member; latest: Item<MoodData> | null }) {
  const [sent, setSent] = useState<string | null>(null)
  const { busy, error, run } = useSubmit()

  async function send(text: string) {
    const ok = await run(() => api.addItem<NudgeData>('nudge', { text, to: partner.id }))
    if (ok) {
      setSent(text)
      setTimeout(() => setSent(null), 2500)
    }
  }

  return (
    <div className="mood partner-mood-sheet">
      {latest ? <MoodView mood={latest} /> : <p className="muted">{t('No check-in yet')}</p>}
      <p className="muted small">{t('Send {name} a quick reply', { name: partner.displayName })}</p>
      <div className="chips" aria-label={t('Send {name} a quick reply', { name: partner.displayName })}>
        {quickReplies().map((text) => (
          <button key={text} className="chip" disabled={busy} onClick={() => send(text)}>
            {sent === text ? t('Sent ✓') : text}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  )
}

function MoodView({ mood }: { mood: Item<MoodData> }) {
  const m = moodFor(mood.data.level)
  return (
    <div className="mood-view">
      <span className="face" aria-hidden>
        {m.face}
      </span>
      <div>
        <p className="mood-label">
          {t(m.label)}
          {mood.visibility === 'private' && <span className="tag">{t('Only me')}</span>}
        </p>
        <MoodReasons reasons={mood.data.reasons} />
        {mood.data.note && <p className="mood-note">{mood.data.note}</p>}
        <p className="muted small">{timeAgo(mood.createdAt)}</p>
      </div>
    </div>
  )
}

function UpcomingCard({ space, today, goTo }: { space: Space; today: string; goTo: (tab: Tab) => void }) {
  const countdowns = useItems<CountdownData>('countdown')
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const { busy, error, run } = useSubmit()
  const pets = useItems<PetData>('pet')
  const trips = useItems<TripData>('trip')
  const list = upcomingDates(
    space,
    countdowns.data ?? [],
    today,
    (pets.data ?? []).map((p) => p.data),
    (trips.data ?? []).map((x) => ({ id: x.id, name: x.data.name, emoji: x.data.emoji, start: x.data.start })),
  ).slice(0, 6)

  async function add(e: FormEvent) {
    e.preventDefault()
    const ok = await run(() => api.addItem<CountdownData>('countdown', { title: title.trim(), date }))
    if (ok) {
      setTitle('')
      setDate('')
      setAdding(false)
      countdowns.reload()
    }
  }

  async function remove(id: string) {
    const item = countdowns.data?.find((c) => c.id === id)
    if (item) await removeWithUndo(item, item.data.title, countdowns.reload)
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>{t('Coming up')}</h2>
        <button className="button small" onClick={() => setAdding((a) => !a)}>
          {adding ? t('Close') : t('Add a date')}
        </button>
      </div>

      {adding && (
        <form className="form inline-form" onSubmit={add}>
          <Field label={t('What')} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={60} placeholder={t('Trip to Penang')} />
          <Field label={t('When')} type="date" value={date} onChange={(e) => setDate(e.target.value)} required min={today} />
          <button className="button primary small" disabled={busy}>
            {t('Add')}
          </button>
        </form>
      )}

      {list.length === 0 ? (
        <p className="muted">{t("Add birthdays in More, or a date you're looking forward to.")}</p>
      ) : (
        <ul className="upcoming">
          {list.map((u) => (
            <li key={u.key}>
              {u.tab ? (
                <button type="button" className="upcoming-open" onClick={() => goTo(u.tab as Tab)}>
                  <p>{u.title}</p>
                  <p className="muted small">{formatDate(u.date, today, { relative: false })}</p>
                </button>
              ) : (
                <div>
                  <p>{u.title}</p>
                  <p className="muted small">{formatDate(u.date, today, { relative: false })}</p>
                </div>
              )}
              <span className={u.daysLeft <= 7 ? 'days soon' : 'days'}>{daysLeftLabel(u.daysLeft)}</span>
              {u.daysLeft <= 30 && (u.key === 'anniversary' || (u.key.startsWith('birthday-') && u.key !== `birthday-${space.me}`)) && (
                <button className="button small gift-link" onClick={() => goTo('wishes')}>
                  🎁 {t('Gift ideas')}
                </button>
              )}
              {u.itemId && (
                <button className="icon-button" onClick={() => remove(u.itemId!)} aria-label={t('Remove {name}', { name: u.title })}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  )
}

function MoodHistory({ space, moods }: { space: Space; moods: Item<MoodData>[] | null }) {
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState(false)
  const list = all ? (moods ?? []) : (moods ?? []).slice(0, 6)
  const name = (id: string) => (id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? '?'))

  if (!open) {
    return (
      <button className="card mood-history-open" onClick={() => setOpen(true)}>
        <span>📈 {t('Mood history')}</span>
        <span className="chevron" aria-hidden>
          ›
        </span>
      </button>
    )
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>{t('Mood history')}</h2>
        <button className="icon-button" onClick={() => setOpen(false)} aria-label={t('Close')}>
          ×
        </button>
      </div>
      <MoodTimeline moods={moods} space={space} />
      <MoodMonth space={space} />
      <ul className="list mood-history">
        {list.map((mood) => {
          const m = moodFor(mood.data.level)
          return (
            <li key={mood.id}>
              <span className="history-face" aria-hidden>
                {m.face}
              </span>
              <div>
                <p>
                  <strong>{name(mood.owner)}</strong> · {t(m.label)}
                  {mood.visibility === 'private' && <span className="tag">{t('Only me')}</span>}
                </p>
                <MoodReasons reasons={mood.data.reasons} />
                {mood.data.note && <p className="mood-note">{mood.data.note}</p>}
              </div>
              <span className="muted small nowrap">{timeAgo(mood.createdAt)}</span>
            </li>
          )
        })}
      </ul>
      {(moods?.length ?? 0) > 6 && (
        <button className="button small" onClick={() => setAll((v) => !v)}>
          {all ? t('Show less') : t('Show more')}
        </button>
      )}
    </section>
  )
}

function Shortcuts({ space, today, goTo }: { space: Space; today: string; goTo: (tab: Tab) => void }) {
  const memories = useItems<MemoryData>('memory')
  const letters = useItems<LetterData>('letter')
  const unopened = unopenedLetters(letters.data, space.me)
  const past = onThisDay(memories.data ?? [], today)
  const habits = useItems<HabitData>('habit')
  const slips = useItems<SlipData>('habit_slip')
  const shopping = useItems<ShoppingData>('shopping')
  const buying = toBuy(shopping.data)
  const occasion = nextOccasion(space, today)
  const talks = useItems<MakeupData>('makeup')
  const talking = !!openTalk(talks.data)
  const bucket = useItems<BucketData>('bucket')
  const asksWaiting = waitingForMe(useItems<AskData>('ask').data, space.me).length
  const choreItems = useItems<ChoreData>('chore')
  const choreDones = useItems<ChoreDoneData>('chore_done')
  const sleeps = useItems<SleepData>('sleep')
  const partnerId = space.members.find((m) => m.id !== space.me)?.id
  const partnerFirst = space.members.find((m) => m.id !== space.me)?.displayName ?? ''
  const chorePoints = weekPoints(choreDones.data ?? [], space.members.map((m) => m.id), weekStart(today))
  const choresDue = (choreItems.data ?? []).filter((c) => choreStatus(c, choreDones.data ?? [], today).due).length
  const sleepList = [...(sleeps.data ?? [])].reverse()
  const partnerAsleep = partnerId ? !!asleepNow(sleepList, partnerId) : false
  const iAmAsleep = !!asleepNow(sleepList, space.me)
  const fullJars = (habits.data ?? []).filter((h) => jarState(h.data, h.id, slips.data ?? []).over).length
  const water = useItems<WaterData>('water')
  const goals = useItems<BodyGoalData>('body_goal')
  const pets = useItems<PetData>('pet').data ?? []
  const periods = useItems<PeriodData>('period').data ?? []
  const meMember = space.members.find((m) => m.id === space.me)
  const myCycle = cycleInfo(periods, space.me, today)
  const theirCycle = partnerId ? cycleInfo(periods, partnerId, today) : null
  const partnerMember = space.members.find((m) => m.id !== space.me)
  const showCycle = tracksPeriod(meMember, periods) || tracksPeriod(partnerMember, periods)
  const cycleText = myCycle.dayOfPeriod
    ? t('Day {n} of my period', { n: myCycle.dayOfPeriod })
    : theirCycle?.dayOfPeriod
      ? t('{name}: day {n}', { name: partnerFirst, n: theirCycle.dayOfPeriod })
      : myCycle.next && myCycle.daysUntilNext !== null
        ? t('Next in about {n} days', { n: myCycle.daysUntilNext })
        : theirCycle?.next && theirCycle.daysUntilNext !== null
          ? t('{name}: in {n} days', { name: partnerFirst, n: theirCycle.daysUntilNext })
          : t('Track your cycle')
  const cycleNow = !!(myCycle.dayOfPeriod || theirCycle?.dayOfPeriod)

  return (
    <>
      <OnThisDayPhotos today={today} />
      {past.map((m) => (
        <MemoryCard
          key={m.id}
          memory={m}
          onOpen={() => goTo('memories')}
          badge={yearsAgo(m.data.date, today) === 1 ? t('On this day · 1 year ago') : t('On this day · {n} years ago', { n: yearsAgo(m.data.date, today) })}
        />
      ))}
      <div className="shortcuts">
        <button className="card shortcut" onClick={() => goTo('memories')}>
          <span className="shortcut-emoji" aria-hidden>
            📸
          </span>
          <span className="shortcut-label">{t('Memories')}</span>
          <span className="muted small">{t('{n} saved', { n: memories.data?.length ?? 0 })}</span>
        </button>
        <button className="card shortcut" onClick={() => goTo('letters')}>
          <span className="shortcut-emoji" aria-hidden>
            💌
          </span>
          <span className="shortcut-label">{t('Letters')}</span>
          <span className={unopened ? 'small accent' : 'muted small'}>{unopened ? t('{n} for you', { n: unopened }) : t('Write one')}</span>
          {unopened > 0 && <span className="badge corner">{unopened}</span>}
        </button>
        <button className="card shortcut" onClick={() => goTo('habits')}>
          <span className="shortcut-emoji" aria-hidden>
            🫙
          </span>
          <span className="shortcut-label">{t('Bad habit jar')}</span>
          <span className={fullJars ? 'small danger-text' : 'muted small'}>
            {fullJars === 1
              ? t('1 jar is full!')
              : fullJars
                ? t('{n} jars are full!', { n: fullJars })
                : (habits.data?.length ?? 0) === 1
                  ? t('1 habit')
                  : t('{n} habits', { n: habits.data?.length ?? 0 })}
          </span>
        </button>
        <button className="card shortcut" onClick={() => goTo('body')}>
          <span className="shortcut-emoji" aria-hidden>
            💧
          </span>
          <span className="shortcut-label">{t('Water & poop')}</span>
          <span className="muted small">💧 {(waterOn(water.data ?? [], space.me, today) / 1000).toFixed(1)} / {(goalOf(goals.data, space.me).waterMl / 1000).toFixed(1)} L</span>
        </button>
        {showCycle && (
          <button
            className="card shortcut"
            onClick={() => goTo('period')}
          >
            <span className="shortcut-emoji" aria-hidden>
              🌸
            </span>
            <span className="shortcut-label">{t('Period')}</span>
            <span className={cycleNow ? 'small accent' : 'muted small'}>{cycleText}</span>
          </button>
        )}
        <button className="card shortcut" onClick={() => goTo('report')}>
          <span className="shortcut-emoji" aria-hidden>
            📊
          </span>
          <span className="shortcut-label">{t('Day report')}</span>
          <span className="muted small">{t('Now · just now · by day')}</span>
        </button>
        <button className="card shortcut" onClick={() => goTo('pets')}>
          <span className="shortcut-emoji" aria-hidden>
            🐾
          </span>
          <span className="shortcut-label">{t('Pets')}</span>
          <span className="muted small">
            {pets.length === 0 ? t('Add your pet') : pets.length <= 2 ? pets.map((p) => p.data.name).join(' · ') : t('{n} pets', { n: pets.length })}
          </span>
        </button>
        <button className="card shortcut" onClick={() => goTo('shopping')}>
          <span className="shortcut-emoji" aria-hidden>
            🛒
          </span>
          <span className="shortcut-label">{t('Shopping list')}</span>
          <span className={buying ? 'small accent' : 'muted small'}>{buying ? t('{n} to buy', { n: buying }) : t('All bought')}</span>
        </button>
        <button className="card shortcut" onClick={() => goTo('wishes')}>
          <span className="shortcut-emoji" aria-hidden>
            🎁
          </span>
          <span className="shortcut-label">{t('Wishlist')}</span>
          <span className={occasion ? 'small accent' : 'muted small'}>
            {occasion ? (occasion.daysLeft === 0 ? `${occasion.title} · ${t('Today!')}` : t('{title} in {n} days', { title: occasion.title, n: occasion.daysLeft })) : t('Wishes & gift ideas')}
          </span>
          {occasion && occasion.daysLeft <= 7 && <span className="badge corner">!</span>}
        </button>
        <button className="card shortcut" onClick={() => goTo('album')}>
          <span className="shortcut-emoji" aria-hidden>
            🖼️
          </span>
          <span className="shortcut-label">{t('Our album')}</span>
          <span className="muted small">{t('All our photos')}</span>
        </button>
        <button className="card shortcut" onClick={() => goTo('more')}>
          <span className="shortcut-emoji" aria-hidden>
            ⚙️
          </span>
          <span className="shortcut-label">{t('Settings')}</span>
        </button>
        <button className="card shortcut" onClick={() => goTo('avatar')}>
          <span className="shortcut-emoji" aria-hidden>
            🧑‍🤝‍🧑
          </span>
          <span className="shortcut-label">{t('Our avatars')}</span>
        </button>
        <button className="card shortcut" onClick={() => goTo('match')}>
          <span className="shortcut-emoji" aria-hidden>
            💞
          </span>
          <span className="shortcut-label">{t('Date match')}</span>
        </button>
        <button className="card shortcut" onClick={() => goTo('draw')}>
          <span className="shortcut-emoji" aria-hidden>
            🎨
          </span>
          <span className="shortcut-label">{t('Draw together')}</span>
        </button>
        <button className="card shortcut" onClick={() => goTo('questions')}>
          <span className="shortcut-emoji" aria-hidden>
            🗨️
          </span>
          <span className="shortcut-label">{t('Daily questions')}</span>
        </button>
        <button className="card shortcut" onClick={() => goTo('badges')}>
          <span className="shortcut-emoji" aria-hidden>
            🏆
          </span>
          <span className="shortcut-label">{t('Badges')}</span>
        </button>
        <button className="card shortcut" onClick={() => goTo('recap')}>
          <span className="shortcut-emoji" aria-hidden>
            🎁
          </span>
          <span className="shortcut-label">{t('Monthly recap')}</span>
          <span className="muted small">{t('Our {month}', { month: monthName(previousMonth(today)) })}</span>
        </button>
        <button className="card shortcut" onClick={() => goTo('notes')}>
          <span className="shortcut-emoji" aria-hidden>
            📝
          </span>
          <span className="shortcut-label">{t('Notes')}</span>
          <span className="muted small">{t('Just for me, or shared')}</span>
        </button>
        <button className="card shortcut" onClick={() => goTo('trips')}>
          <span className="shortcut-emoji" aria-hidden>
            ✈️
          </span>
          <span className="shortcut-label">{t('Trips')}</span>
          <span className="muted small">{t('Plan, pack, budget')}</span>
        </button>
        <button className="card shortcut" onClick={() => goTo('asks')}>
          <span className="shortcut-emoji" aria-hidden>
            🙋
          </span>
          <span className="shortcut-label">{t('Can I?')}</span>
          <span className={asksWaiting ? 'small accent' : 'muted small'}>{asksWaiting ? t('{n} for you', { n: asksWaiting }) : t('Ask your partner')}</span>
          {asksWaiting > 0 && <span className="badge corner">{asksWaiting}</span>}
        </button>
        <button className="card shortcut" onClick={() => goTo('bucket')}>
          <span className="shortcut-emoji" aria-hidden>
            🪣
          </span>
          <span className="shortcut-label">{t('Bucket list')}</span>
          <span className="muted small">{t('{todo} to do · {done} done', bucketCounts(bucket.data))}</span>
        </button>
        <button className="card shortcut" onClick={() => goTo('chores')}>
          <span className="shortcut-emoji" aria-hidden>
            🧽
          </span>
          <span className="shortcut-label">{t('Chores')}</span>
          <span className={choresDue ? 'small accent' : 'muted small'}>
            {choresDue ? t('{n} due', { n: choresDue }) : t('Me {a} · {name} {b}', { a: chorePoints[space.me] ?? 0, name: partnerFirst, b: partnerId ? (chorePoints[partnerId] ?? 0) : 0 })}
          </span>
        </button>
        <button className="card shortcut" onClick={() => goTo('sleep')}>
          <span className="shortcut-emoji" aria-hidden>
            😴
          </span>
          <span className="shortcut-label">{t('Sleep')}</span>
          <span className="muted small">{partnerAsleep ? `💤 ${t('{name} is asleep', { name: partnerFirst })}` : iAmAsleep ? `🌙 ${t('Sleeping…')}` : t('Good night & morning')}</span>
        </button>
        <button className={talking ? 'card shortcut emergency talking' : 'card shortcut emergency'} onClick={() => goTo('makeup')}>
          <span className="sos-tag">🚨 {t('Emergency')}</span>
          <span className="shortcut-emoji" aria-hidden>
            💋
          </span>
          <span className="shortcut-label">{t('Kiss & make up')}</span>
          <span className={talking ? 'small sos-text' : 'muted small'}>{talking ? t('A talk is open') : t('Only when we fight')}</span>
        </button>
      </div>
    </>
  )
}

function MoodReasons({ reasons }: { reasons?: string[] }) {
  const list = (reasons ?? []).map(reasonOf).filter(Boolean)
  if (!list.length) return null
  return <p className="mood-reason-line">{list.map((r) => `${r!.emoji} ${t(r!.label)}`).join(' · ')}</p>
}

/** The last 30 days for each of us: one face per day (the day's average), and what our moods were most about. */
function MoodMonth({ space }: { space: Space }) {
  const all = useItems<MoodData>('mood')
  const today = todayISO()
  if (!all.data) return null
  const people = [...space.members].sort((a) => (a.id === space.me ? -1 : 1))
  const from = moodDays([], '', today)[0].day
  return (
    <div className="mood-month">
      <p className="recap-sub">{t('Last 30 days')}</p>
      {people.map((p) => {
        const days = moodDays(all.data!, p.id, today)
        const logged = days.filter((d) => d.level !== null)
        const avg = logged.length ? logged.reduce((s, d) => s + d.level!, 0) / logged.length : null
        const reasons = topReasons(all.data!, p.id, from)
        return (
          <div key={p.id} className="mood-month-person">
            <p className="small">
              <strong>{p.id === space.me ? t('Me') : p.displayName}</strong>
              {avg !== null && (
                <span className="muted">
                  {' '}
                  · {t('Mostly {mood}', { mood: `${moodFor(Math.round(avg) as MoodLevel).face} ${t(moodFor(Math.round(avg) as MoodLevel).label)}` })}
                </span>
              )}
            </p>
            <div className="mood-month-strip" role="img" aria-label={t('{n} check-in days', { n: logged.length })}>
              {days.map((d) => (
                <span key={d.day} title={d.day} className={d.level === null ? 'empty' : `lv${Math.round(d.level)}`}>
                  {d.level === null ? '' : moodFor(Math.round(d.level) as MoodLevel).face}
                </span>
              ))}
            </div>
            {reasons.length > 0 && (
              <p className="muted small">
                {t('Mostly about: {list}', { list: reasons.map((r) => `${reasonOf(r.key)?.emoji ?? ''} ${t(reasonOf(r.key)?.label ?? r.key)} ×${r.count}`).join(', ') })}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
