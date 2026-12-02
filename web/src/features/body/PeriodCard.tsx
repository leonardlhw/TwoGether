import { useState } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { addDays, formatDate, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { getLang, t } from '../../lib/i18n'
import { Segmented } from '../../components/Segmented'
import { DAY_SHORT } from '../bucket/bucketDays'
import type { Item, Member, Space } from '../../lib/types'
import type { ShoppingData } from '../shopping/ShoppingScreen'
import {
  CARE_ACTIONS,
  FLOWS,
  NEEDS,
  RESTOCK,
  SYMPTOMS,
  careOf,
  cycleHistory,
  dayStatus,
  dayOdds,
  type DayOdds,
  monthDays,
  cycleSettingsOf,
  type CycleSettingsData,
  dayTip,
  daysLate,
  needOf,
  periodProblem,
  pmsSoon,
  worstDay,
  type CareAskData,
  type CareData,
  type PeriodDayData,
} from './careLogic'
import { cycleInfo, tracksPeriod, whose, type CycleInfo, type PeriodData } from './periodLogic'

/** The 🌸 Period page (opened from the shortcut on Us). */
export function PeriodScreen({ space }: { space: Space }) {
  const periods = useItems<PeriodData>('period')
  const days = useItems<PeriodDayData>('period_day')
  const settings = useItems<CycleSettingsData>('cycle_settings')
  const asks = useItems<CareAskData>('care_ask')
  const care = useItems<CareData>('care')
  const today = todayISO()
  const me = space.members.find((m) => m.id === space.me)
  const partner = space.members.find((m) => m.id !== space.me)
  const list = periods.data ?? []
  const mine = tracksPeriod(me, list)
  const theirs = tracksPeriod(partner, list)
  const myCycle = cycleInfo(list, space.me, today)
  const partnerCycle = partner ? cycleInfo(list, partner.id, today) : null
  const todayAsks = (asks.data ?? []).filter((a) => a.data.date === today)
  const todayCare = (care.data ?? []).filter((c) => c.data.date === today)

  if (!mine && !theirs) {
    return (
      <div className="stack">
        <p className="empty-note">{t('Nobody here tracks a period yet.')}</p>
      </div>
    )
  }

  const people = [mine ? me : undefined, theirs ? partner : undefined].filter((m): m is Member => !!m)

  return (
    <div className="stack">
      <CycleCalendar space={space} people={people} periods={list} dayLogs={days.data ?? []} settingsOf={(id) => cycleSettingsOf(settings.data, id)} onChanged={() => periods.reload()} />
      {mine && (
        <MyCycle
          settings={cycleSettingsOf(settings.data, space.me)}
          settingsItem={(settings.data ?? []).filter((x) => x.owner === space.me).at(-1) ?? null}
          onSettings={settings.reload}
          space={space}
          cycle={myCycle}
          periods={list}
          dayLogs={days.data ?? []}
          onChanged={() => {
            periods.reload()
            days.reload()
          }}
        />
      )}
      {mine && partner && (
        <MyCare
          partner={partner}
          asks={todayAsks.filter((a) => a.owner === space.me)}
          care={todayCare.filter((c) => c.data.to === space.me)}
          onChanged={() => {
            asks.reload()
            care.reload()
          }}
        />
      )}
      {theirs && partner && partnerCycle && (
        <PartnerCycle
          settings={cycleSettingsOf(settings.data, partner.id)}
          space={space}
          partner={partner}
          cycle={partnerCycle}
          periods={list}
          dayLogs={days.data ?? []}
          asks={todayAsks.filter((a) => a.owner === partner.id)}
          care={todayCare.filter((c) => c.owner === space.me)}
          onChanged={() => {
            periods.reload()
            asks.reload()
            care.reload()
          }}
        />
      )}
      {mine && <History periods={list} owner={space.me} title={t('My cycles')} onChanged={periods.reload} />}
      {theirs && partner && <History periods={list} owner={partner.id} title={t('{name}’s cycles', { name: partner.displayName })} onChanged={periods.reload} />}
    </div>
  )
}

/** Kept for older imports: the page itself. */
export const PeriodCard = PeriodScreen

function statusLine(cycle: CycleInfo, late: number): string {
  if (cycle.dayOfPeriod) return t('Day {n} of my period', { n: cycle.dayOfPeriod })
  if (late) return t('{n} days late', { n: late })
  if (!cycle.next) return t('Tap when your period starts')
  return cycle.daysUntilNext === 0 ? t('Might start today') : t('Next in about {n} days', { n: cycle.daysUntilNext ?? 0 })
}

function MyCycle({
  space,
  cycle,
  periods,
  dayLogs,
  onChanged,
  settings,
  settingsItem,
  onSettings,
}: {
  space: Space
  cycle: CycleInfo
  periods: Item<PeriodData>[]
  dayLogs: Item<PeriodDayData>[]
  onChanged: () => void
  settings: CycleSettingsData
  settingsItem: Item<CycleSettingsData> | null
  onSettings: () => void
}) {
  const [adding, setAdding] = useState(false)
  const [tuning, setTuning] = useState(false)
  const { busy, error, run } = useSubmit()
  const today = todayISO()
  const partner = space.members.find((m) => m.id !== space.me)
  const late = cycle.dayOfPeriod ? 0 : daysLate(periods, space.me, cycle.cycle, today)
  const pms = pmsSoon(cycle.daysUntilNext, !!cycle.dayOfPeriod, settings.pmsDays)
  const last = cycle.last

  async function started() {
    if (await run(() => api.addItem<PeriodData>('period', { start: today, end: null }))) onChanged()
  }
  async function ended() {
    if (last && (await run(() => api.updateItem<PeriodData>(last.id, { ...last.data, end: today }, last.owner === space.me ? last.visibility : undefined)))) onChanged()
  }
  async function togglePrivate() {
    if (last && last.owner === space.me && (await run(() => api.updateItem(last.id, last.data, last.visibility === 'private' ? 'shared' : 'private')))) onChanged()
  }

  return (
    <section className="card period-card">
      <h2>🌸 {t('My cycle')}</h2>
      <div className="period-me">
        {late > 0 && <p className="period-big">{statusLine(cycle, late)}</p>}
        {late > 0 && <p className="period-note">🕊️ {t('No worries, cycles shift. If it keeps happening, it’s worth a check-up.')}</p>}
        {pms && <p className="period-note">🌙 {t('PMS days: be gentle with yourself. It may start in {n} days.', { n: cycle.daysUntilNext ?? 0 })}</p>}
        {cycle.dayOfPeriod ? (
          <button className="button primary" onClick={ended} disabled={busy}>
            {t('It ended today')}
          </button>
        ) : (
          <button className="button primary" onClick={started} disabled={busy}>
            🩸 {t('My period started today')}
          </button>
        )}
        <div className="row period-links">
          <button className="link-button" onClick={() => setAdding(true)}>
            ＋ {t('Add an earlier one')}
          </button>
          <button className="link-button" onClick={() => setTuning(true)}>
            ⚙️ {t('Adjust predictions')}
          </button>
          {last && partner && last.owner === space.me && (
            <button className="link-button" onClick={togglePrivate} disabled={busy}>
              {last.visibility === 'private' ? `🔒 ${t('Hidden from {name}', { name: partner.displayName })}` : `💗 ${t('{name} can see it', { name: partner.displayName })}`}
            </button>
          )}
        </div>
      </div>
      {(cycle.dayOfPeriod || pms) && <FeelToday key={dayLogs.find((l) => whose(l) === space.me && l.data.date === today)?.id ?? 'new'} me={space.me} onPeriod={!!cycle.dayOfPeriod} logs={dayLogs} onChanged={onChanged} />}
      {error && <p className="error">{error}</p>}
      {adding && <AddPeriodSheet who={space.me} me={space.me} allPeriods={periods} list={periods.filter((p) => whose(p) === space.me)} onClose={() => setAdding(false)} onSaved={onChanged} />}
      {tuning && <CycleSettingsSheet item={settingsItem} settings={settings} onClose={() => setTuning(false)} onSaved={onSettings} />}
    </section>
  )
}

/** She knows her body best: how many PMS days, and when ovulation comes. Both of us see the result. */
function CycleSettingsSheet({ item, settings, onClose, onSaved }: { item: Item<CycleSettingsData> | null; settings: CycleSettingsData; onClose: () => void; onSaved: () => void }) {
  const [pmsDays, setPmsDays] = useState(settings.pmsDays)
  const [luteal, setLuteal] = useState(settings.luteal)
  const { busy, error, run } = useSubmit()
  async function save(data: CycleSettingsData) {
    if (await run(() => (item ? api.updateItem<CycleSettingsData>(item.id, data) : api.addItem<CycleSettingsData>('cycle_settings', data)))) {
      onSaved()
      onClose()
    }
  }
  return (
    <Sheet title={`⚙️ ${t('Adjust predictions')}`} onClose={onClose}>
      <div className="form">
        <div className="field">
          <span className="field-label">🌙 {t('PMS usually starts')}</span>
          <div className="chips">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <button key={n} type="button" className={pmsDays === n ? 'chip selected' : 'chip'} aria-pressed={pmsDays === n} onClick={() => setPmsDays(n)}>
                {t('{n} days before', { n })}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="field-label">🥚 {t('Ovulation comes')}</span>
          <div className="chips">
            {[10, 11, 12, 13, 14, 15, 16].map((n) => (
              <button key={n} type="button" className={luteal === n ? 'chip selected' : 'chip'} aria-pressed={luteal === n} onClick={() => setLuteal(n)}>
                {t('{n} days before', { n })}
              </button>
            ))}
          </div>
          <p className="field-hint">{t('Usually 14 days before a period. Change it only if you know yours (for example from ovulation tests). It moves the fertile window.')}</p>
        </div>
        <p className="field-hint">{t('Cycle length and period length are worked out from your logs.')}</p>
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button className="button primary" onClick={() => save({ pmsDays, luteal })} disabled={busy}>
            {t('Save')}
          </button>
        </div>
        {(settings.pmsDays !== 3 || settings.luteal !== 14) && (
          <button className="link-button" onClick={() => save({ pmsDays: 3, luteal: 14 })} disabled={busy}>
            {t('Back to the usual (3 and 14 days)')}
          </button>
        )}
      </div>
    </Sheet>
  )
}

/** How I feel today: symptom chips and (on a period) flow. Saved as one log per day. */
function FeelToday({ me, onPeriod, logs, onChanged }: { me: string; onPeriod: boolean; logs: Item<PeriodDayData>[]; onChanged: () => void }) {
  const today = todayISO()
  const mine = logs.find((l) => whose(l) === me && l.data.date === today)
  const [draft, setDraft] = useState<PeriodDayData>(mine?.data ?? { date: today, symptoms: [], flow: null })
  const { busy, run } = useSubmit()
  const data = draft

  async function save(next: PeriodDayData) {
    setDraft(next)
    const ok = await run(() => (mine ? api.updateItem<PeriodDayData>(mine.id, next) : api.addItem<PeriodDayData>('period_day', next)))
    if (ok) onChanged()
  }
  function toggle(id: string) {
    const has = data.symptoms.includes(id)
    // "Feeling fine" and the rest don't go together.
    const rest = data.symptoms.filter((s) => s !== id && (id === 'fine' ? false : s !== 'fine'))
    void save({ ...data, symptoms: has ? rest : [...rest, id] })
  }

  return (
    <div className="period-feel">
      <h3>{t('How I feel today')}</h3>
      <div className="chips">
        {SYMPTOMS.map((s) => (
          <button key={s.id} className={data.symptoms.includes(s.id) ? 'chip selected' : 'chip'} onClick={() => toggle(s.id)} disabled={busy}>
            {s.emoji} {t(s.label)}
          </button>
        ))}
      </div>
      {onPeriod && (
        <div className="period-flow" role="group" aria-label={t('Flow')}>
          <span className="muted small">{t('Flow')}</span>
          {FLOWS.map((f) => (
            <button key={f.id} className={data.flow === f.id ? 'chip selected' : 'chip'} onClick={() => void save({ ...data, flow: data.flow === f.id ? null : f.id })} disabled={busy}>
              {'●'.repeat(f.dots)} {t(f.label)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** What I need today (asked of my partner), and the care I got today, with a thank-you. */
function MyCare({ partner, asks, care, onChanged }: { partner: Member; asks: Item<CareAskData>[]; care: Item<CareData>[]; onChanged: () => void }) {
  const { busy, error, run } = useSubmit()
  const today = todayISO()

  async function ask(need: string) {
    if (await run(() => api.addItem<CareAskData>('care_ask', { need, date: today, answer: null }))) onChanged()
  }
  async function thankAsk(a: Item<CareAskData>) {
    if (await run(() => api.updateItem<CareAskData>(a.id, { ...a.data, thanks: true }))) onChanged()
  }
  async function thankCare(c: Item<CareData>) {
    if (await run(() => api.updateItem<CareData>(c.id, { ...c.data, thanks: true }))) onChanged()
  }

  return (
    <section className="card">
      <h2>💗 {t('What I need today')}</h2>
      <p className="muted small">{t('Tap one and {name} gets it on their phone.', { name: partner.displayName })}</p>
      <div className="care-grid">
        {NEEDS.map((n) => (
          <button key={n.id} className={asks.some((a) => a.data.need === n.id && a.data.answer !== 'done') ? 'care-button done' : 'care-button'} onClick={() => ask(n.id)} disabled={busy}>
            <span aria-hidden>{n.emoji}</span>
            {t(n.label)}
          </button>
        ))}
      </div>
      {(asks.length > 0 || care.length > 0) && (
        <ul className="list care-today">
          {asks.map((a) => {
            const n = needOf(a.data.need)
            return (
              <li key={a.id}>
                <span>
                  {n?.emoji} {t(n?.label ?? '')} ·{' '}
                  <span className={a.data.answer ? 'accent' : 'muted'}>
                    {a.data.answer === 'done' ? t('Done 💗') : a.data.answer === 'coming' ? t('On the way 🏃') : t('Waiting…')}
                  </span>
                </span>
                {a.data.answer && (a.data.thanks ? <span className="muted small">{t('Thanked')}</span> : <ThankButton onClick={() => thankAsk(a)} disabled={busy} />)}
              </li>
            )
          })}
          {care.map((c) => {
            const action = careOf(c.data.action)
            return (
              <li key={c.id}>
                <span>
                  {action?.emoji} {t(action?.sent ?? '', { name: partner.displayName })}
                </span>
                {c.data.thanks ? <span className="muted small">{t('Thanked')}</span> : <ThankButton onClick={() => thankCare(c)} disabled={busy} />}
              </li>
            )
          })}
        </ul>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  )
}

function ThankButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button className="button small thank-button" onClick={onClick} disabled={disabled}>
      💗 {t('Thank you')}
    </button>
  )
}

/** My partner's cycle: track it for them, answer their requests, take care of them, get ready. */
function PartnerCycle({
  space,
  partner,
  cycle,
  periods,
  dayLogs,
  asks,
  care,
  onChanged,
  settings,
}: {
  space: Space
  partner: Member
  cycle: CycleInfo
  periods: Item<PeriodData>[]
  dayLogs: Item<PeriodDayData>[]
  asks: Item<CareAskData>[]
  care: Item<CareData>[]
  onChanged: () => void
  settings: CycleSettingsData
}) {
  const [adding, setAdding] = useState(false)
  const [stocking, setStocking] = useState(false)
  const { busy, error, run } = useSubmit()
  const today = todayISO()
  const name = partner.displayName
  const late = cycle.dayOfPeriod ? 0 : daysLate(periods, partner.id, cycle.cycle, today)
  const pms = pmsSoon(cycle.daysUntilNext, !!cycle.dayOfPeriod, settings.pmsDays)
  const feel = dayLogs.find((l) => whose(l) === partner.id && l.data.date === today)
  const cramps = cycle.dayOfPeriod ? worstDay(periods, dayLogs, partner.id, 'cramps', today) : null
  const restockSoon = !cycle.dayOfPeriod && cycle.daysUntilNext !== null && cycle.daysUntilNext >= 0 && cycle.daysUntilNext <= 3
  const last = cycle.last

  async function started() {
    if (await run(() => api.addItem<PeriodData>('period', { start: today, end: null, who: partner.id }))) onChanged()
  }
  async function ended() {
    if (last && (await run(() => api.updateItem<PeriodData>(last.id, { ...last.data, end: today })))) onChanged()
  }
  async function answer(a: Item<CareAskData>, next: 'coming' | 'done') {
    if (await run(() => api.updateItem<CareAskData>(a.id, { ...a.data, answer: next }))) onChanged()
  }
  async function send(action: string) {
    if (await run(() => api.addItem<CareData>('care', { action, to: partner.id, date: today }))) onChanged()
  }

  const status = cycle.dayOfPeriod
    ? t('{name}: day {n} of their period. Be extra gentle 💗', { name, n: cycle.dayOfPeriod })
    : late
      ? t('{name}’s period is {n} days late', { name, n: late })
      : !cycle.next
        ? t('Not tracked yet. You can log it for {name}.', { name })
        : pms
          ? t('{name}’s period may start in {n} days. Extra hugs ready 💗', { name, n: cycle.daysUntilNext ?? 0 })
          : t('{name}: next period in about {n} days', { name, n: cycle.daysUntilNext ?? 0 })

  return (
    <section className="card period-card">
      <h2>🌸 {t('{name}’s cycle', { name })}</h2>
      <p className="period-partner">{status}</p>
      {feel && (feel.data.symptoms.length > 0 || feel.data.flow) && (
        <p className="period-feel-line">
          {t('Today:')}{' '}
          {feel.data.symptoms
            .map((id) => SYMPTOMS.find((s) => s.id === id))
            .filter(Boolean)
            .map((s) => `${s!.emoji} ${t(s!.label)}`)
            .join(' · ')}
          {feel.data.flow ? ` · ${t('Flow')}: ${t(FLOWS.find((f) => f.id === feel.data.flow)!.label)}` : ''}
        </p>
      )}

      {asks.length > 0 && (
        <ul className="list care-today">
          {asks.map((a) => {
            const n = needOf(a.data.need)
            return (
              <li key={a.id}>
                <span>
                  {n?.emoji} {t('{name} needs: {what}', { name, what: t(n?.label ?? '') })}
                  {a.data.thanks && <span className="muted small"> · {t('Thanked you 💗')}</span>}
                </span>
                {a.data.answer === 'done' ? (
                  <span className="accent small">{t('Done 💗')}</span>
                ) : (
                  <span className="row care-answer">
                    {a.data.answer !== 'coming' && (
                      <button className="button small" onClick={() => answer(a, 'coming')} disabled={busy}>
                        🏃 {t('On my way')}
                      </button>
                    )}
                    <button className="button small primary" onClick={() => answer(a, 'done')} disabled={busy}>
                      💗 {t('Done')}
                    </button>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {(cycle.dayOfPeriod || pms) && (
        <div className="period-tip">
          <p>💡 {t(dayTip(cycle.dayOfPeriod ?? 1))}</p>
          {cramps && <p>📈 {t('Last time, {name}’s cramps were worst on day {n}.', { name, n: cramps })}</p>}
        </div>
      )}

      <h3>{t('Take care of {name}', { name })}</h3>
      <div className="care-grid two">
        {CARE_ACTIONS.map((c) => {
          const sent = care.find((x) => x.data.action === c.id)
          return (
            <button key={c.id} className={sent ? 'care-button done' : 'care-button'} onClick={() => send(c.id)} disabled={busy || !!sent}>
              <span aria-hidden>{c.emoji}</span>
              {t(c.label)}
              {sent && <small aria-label={sent.data.thanks ? t('Thanked you 💗') : t('Sent')}>{sent.data.thanks ? '💗' : '✓'}</small>}
            </button>
          )
        })}
      </div>

      {restockSoon && (
        <div className="period-note restock">
          <span>🛒 {t('It may start soon. Stock up?')}</span>
          <button className="button small" onClick={() => setStocking(true)}>
            {t('Pick items')}
          </button>
        </div>
      )}

      <div className="period-me">
        {cycle.dayOfPeriod ? (
          <button className="button" onClick={ended} disabled={busy}>
            {t('{name}’s period ended today', { name })}
          </button>
        ) : (
          <button className="button" onClick={started} disabled={busy}>
            🩸 {t('{name}’s period started today', { name })}
          </button>
        )}
        <div className="row period-links">
          <button className="link-button" onClick={() => setAdding(true)}>
            ＋ {t('Add an earlier one')}
          </button>
          {!restockSoon && (
            <button className="link-button" onClick={() => setStocking(true)}>
              🛒 {t('Stock up')}
            </button>
          )}
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      {adding && <AddPeriodSheet who={partner.id} me={space.me} allPeriods={periods} list={periods.filter((p) => whose(p) === partner.id)} onClose={() => setAdding(false)} onSaved={onChanged} />}
      {stocking && <RestockSheet onClose={() => setStocking(false)} />}
    </section>
  )
}

/** Pick what to buy before a period; adds them to the shared shopping list. */
/** What we usually stock up on: our own extra items, and what we picked last time (one shared record). */
interface RestockData {
  custom: string[]
  last: string[]
}

/** Pick what to buy before a period; adds them to the shared shopping list, and remembers our picks. */
function RestockSheet({ onClose }: { onClose: () => void }) {
  const shopping = useItems<ShoppingData>('shopping')
  const saved = useItems<RestockData>('restock')
  const mine = saved.data?.at(-1) ?? null
  const open = new Set((shopping.data ?? []).filter((s) => !s.data.done).map((s) => s.data.text.toLowerCase()))
  const [custom, setCustom] = useState<string[] | null>(null)
  const [picked, setPicked] = useState<string[] | null>(null)
  const [newItem, setNewItem] = useState('')
  const { busy, error, run } = useSubmit()
  const customList = custom ?? mine?.data.custom ?? []
  const pickedList = picked ?? mine?.data.last ?? ['Pads', 'Chocolate']
  // Built-in ones are shown in my language; our own exactly as we typed them.
  const label = (r: string) => (RESTOCK.includes(r) ? t(r) : r)
  const toggle = (r: string) => setPicked(pickedList.includes(r) ? pickedList.filter((x) => x !== r) : [...pickedList, r])

  function addOwn() {
    const text = newItem.trim()
    if (!text) return
    if (!customList.some((c) => c.toLowerCase() === text.toLowerCase()) && !RESTOCK.some((r) => t(r).toLowerCase() === text.toLowerCase())) setCustom([...customList, text])
    if (!pickedList.includes(text)) setPicked([...pickedList, text])
    setNewItem('')
  }
  function forget(r: string) {
    setCustom(customList.filter((x) => x !== r))
    setPicked(pickedList.filter((x) => x !== r))
  }

  async function add() {
    const items = pickedList.map(label).filter((text) => !open.has(text.toLowerCase()))
    const remember: RestockData = { custom: customList, last: pickedList }
    const ok = await run(async () => {
      await Promise.all(items.map((text) => api.addItem<ShoppingData>('shopping', { text, done: false })))
      await (mine ? api.updateItem<RestockData>(mine.id, remember) : api.addItem<RestockData>('restock', remember))
    })
    if (ok) onClose()
  }

  return (
    <Sheet title={`🛒 ${t('Stock up')}`} onClose={onClose}>
      <div className="form">
        <p className="field-hint">{t('Added to your shopping list (things already on it are skipped). We remember what you pick.')}</p>
        <div className="chips">
          {[...RESTOCK, ...customList].map((r) => (
            <span key={r} className="restock-chip">
              <button type="button" className={pickedList.includes(r) ? 'chip selected' : 'chip'} onClick={() => toggle(r)}>
                {label(r)}
              </button>
              {customList.includes(r) && (
                <button type="button" className="restock-forget" onClick={() => forget(r)} aria-label={t('Remove {what}', { what: r })}>
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
        <form
          className="row restock-add"
          onSubmit={(e) => {
            e.preventDefault()
            addOwn()
          }}
        >
          <Field label={t('Add your own')} value={newItem} onChange={(e) => setNewItem(e.target.value)} maxLength={40} placeholder={t('Ice cream')} />
          <button type="submit" className="button small" disabled={!newItem.trim()}>
            ＋
          </button>
        </form>
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button className="button primary" onClick={add} disabled={busy || pickedList.length === 0}>
            {t('Add {n} to shopping list', { n: pickedList.length })}
          </button>
        </div>
      </div>
    </Sheet>
  )
}

/** Past cycles: when each started, how long it lasted, and the cycle length; plus the averages. */
function History({ periods, owner, title, onChanged }: { periods: Item<PeriodData>[]; owner: string; title: string; onChanged: () => void }) {
  const rows = cycleHistory(periods, owner)
  const [all, setAll] = useState(false)
  const [editing, setEditing] = useState<Item<PeriodData> | null>(null)
  if (rows.length === 0) return null
  const info = cycleInfo(periods, owner, todayISO())
  const shown = all ? rows : rows.slice(0, 4)
  return (
    <section className="card">
      <h2>📅 {title}</h2>
      <p className="muted small">{t('Average: {cycle}-day cycle, lasts {length} days', { cycle: info.cycle, length: info.length })}</p>
      <ul className="list period-history">
        {shown.map((r) => (
          <li key={r.id}>
            <button className="period-row" onClick={() => setEditing(periods.find((p) => p.id === r.id) ?? null)}>
              <span>{formatDate(r.start)}</span>
              <span className="muted small">
                {r.length ? t('{n} days', { n: r.length }) : t('ongoing')}
                {r.cycle ? ` · ${t('{n}-day cycle', { n: r.cycle })}` : ''}
              </span>
              <span className="chevron" aria-hidden>
                ›
              </span>
            </button>
          </li>
        ))}
      </ul>
      {rows.length > 4 && (
        <button className="link-button" onClick={() => setAll((a) => !a)}>
          {all ? t('Show less') : t('Show all {n}', { n: rows.length })}
        </button>
      )}
      <p className="field-hint">{t('Tap one to change its dates or remove it.')}</p>
      {editing && <EditPeriodSheet item={editing} periods={periods} onClose={() => setEditing(null)} onSaved={onChanged} />}
    </section>
  )
}

/** Change a period's dates (or mark it still going), or remove it. */
function EditPeriodSheet({ item, periods, onClose, onSaved }: { item: Item<PeriodData>; periods: Item<PeriodData>[]; onClose: () => void; onSaved: () => void }) {
  const today = todayISO()
  const [start, setStart] = useState(item.data.start)
  const [end, setEnd] = useState(item.data.end ?? '')
  const [going, setGoing] = useState(!item.data.end)
  const { busy, error, run, setError } = useSubmit()

  async function save() {
    const problem = periodProblem(periods, whose(item), start, going ? null : end || null, today, item.id)
    if (problem) return setError(t(problem))
    if (!going && !end) return setError(t('Pick when it ended, or tick “Still going”.'))
    if (await run(() => api.updateItem<PeriodData>(item.id, { ...item.data, start, end: going ? null : end }))) {
      onSaved()
      onClose()
    }
  }
  async function remove() {
    if (window.confirm(t('Delete this period?')) && (await run(() => api.removeItem(item.id)))) {
      onSaved()
      onClose()
    }
  }

  return (
    <Sheet title={`✏️ ${t('Edit period')}`} onClose={onClose}>
      <div className="form">
        <div className="due-fields">
          <Field label={t('Started')} type="date" value={start} max={today} onChange={(e) => setStart(e.target.value)} />
          {!going && <Field label={t('Ended')} type="date" value={end} min={start} max={today} onChange={(e) => setEnd(e.target.value)} />}
        </div>
        <label className="check">
          <input type="checkbox" checked={going} onChange={(e) => setGoing(e.target.checked)} />
          {t('Still going')}
        </label>
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button className="button primary" onClick={save} disabled={busy}>
            {t('Save')}
          </button>
        </div>
        <button className="button danger" onClick={remove} disabled={busy}>
          🗑 {t('Delete this period')}
        </button>
      </div>
    </Sheet>
  )
}

function AddPeriodSheet({ who, me, list, allPeriods, onClose, onSaved }: { who: string; me: string; list: Item<PeriodData>[]; allPeriods: Item<PeriodData>[]; onClose: () => void; onSaved: () => void }) {
  const [editing, setEditing] = useState<Item<PeriodData> | null>(null)
  const today = todayISO()
  const [start, setStart] = useState(addDays(today, -28))
  const [end, setEnd] = useState(addDays(today, -24))
  const { busy, error, run, setError } = useSubmit()

  async function save() {
    const problem = periodProblem(allPeriods, who, start, end || null, today)
    if (problem) return setError(t(problem))
    const data: PeriodData = { start, end: end || null }
    if (who !== me) data.who = who
    if (await run(() => api.addItem<PeriodData>('period', data))) {
      onSaved()
      onClose()
    }
  }
  async function remove(p: Item<PeriodData>) {
    if (window.confirm(t('Delete this period?')) && (await run(() => api.removeItem(p.id)))) onSaved()
  }

  return (
    <Sheet title={`🌸 ${t('Add an earlier one')}`} onClose={onClose}>
      <div className="form">
        <div className="due-fields">
          <Field label={t('Started')} type="date" value={start} max={today} onChange={(e) => setStart(e.target.value)} />
          <Field label={t('Ended')} type="date" value={end} max={today} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <p className="field-hint">{t('A few past periods make the prediction better.')}</p>
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button className="button primary" onClick={save} disabled={busy}>
            {t('Save')}
          </button>
        </div>
        {list.length > 0 && (
          <ul className="list period-list">
            {[...list].reverse().slice(0, 8).map((p) => (
              <li key={p.id}>
                <button className="link-button" onClick={() => setEditing(p)}>
                  {formatDate(p.data.start)}
                  {p.data.end ? ` – ${formatDate(p.data.end)}` : ''} ✏️
                </button>
                <button className="icon-button" onClick={() => remove(p)} aria-label={t('Delete')}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {editing && <EditPeriodSheet item={editing} periods={allPeriods} onClose={() => setEditing(null)} onSaved={onSaved} />}
    </Sheet>
  )
}

/** A month calendar: logged period days, predicted ones, PMS days, today. Tap a day to log or fix it. */
function CycleCalendar({ space, people, periods, dayLogs, settingsOf, onChanged }: { space: Space; people: Member[]; periods: Item<PeriodData>[]; dayLogs: Item<PeriodDayData>[]; settingsOf: (id: string) => CycleSettingsData; onChanged: () => void }) {
  const today = todayISO()
  const [who, setWho] = useState(people[0]?.id ?? space.me)
  const [month, setMonth] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }))
  const [open, setOpen] = useState<string | null>(null)
  const person = people.find((p) => p.id === who) ?? people[0]
  if (!person) return null
  const info = cycleInfo(periods, person.id, today)
  const cells = monthDays(month.y, month.m)
  const title = new Date(month.y, month.m, 1).toLocaleDateString(getLang() === 'zh' ? 'zh-CN' : 'en', { month: 'long', year: 'numeric' })
  const mine = person.id === space.me
  const tune = settingsOf(person.id)
  const status = (date: string) => dayStatus(periods, person.id, date, today, info.cycle, info.length, tune.pmsDays)
  const odds = (date: string) => dayOdds(periods, person.id, date, today, info.cycle, info.length, tune)
  const move = (n: number) => setMonth(({ y, m }) => ({ y: m + n < 0 ? y - 1 : m + n > 11 ? y + 1 : y, m: (m + n + 12) % 12 }))
  const headline = info.dayOfPeriod
    ? mine
      ? t('Day {n} of my period', { n: info.dayOfPeriod })
      : t('{name}: day {n}', { name: person.displayName, n: info.dayOfPeriod })
    : info.next
      ? info.daysUntilNext === 0
        ? t('Might start today')
        : t('Next in about {n} days', { n: info.daysUntilNext ?? 0 })
      : t('Tap a day to log a period')

  return (
    <section className="card cycle-cal">
      {people.length > 1 && (
        <Segmented
          value={who}
          options={people.map((p) => ({ value: p.id, label: p.id === space.me ? t('Me') : p.displayName }))}
          onChange={setWho}
          label={t('Whose cycle')}
        />
      )}
      <div className="cycle-head">
        <div>
          <p className="period-big">🌸 {headline}</p>
          {info.next && !info.dayOfPeriod && (
            <p className="muted small">{t('Around {date} · {cycle}-day cycle', { date: formatDate(info.next, today), cycle: info.cycle })}</p>
          )}
        </div>
      </div>
      <div className="cal-nav">
        <button className="icon-button" onClick={() => move(-1)} aria-label={t('Previous month')}>
          ‹
        </button>
        <button className="cal-title" onClick={() => setMonth({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 })}>
          {title}
        </button>
        <button className="icon-button" onClick={() => move(1)} aria-label={t('Next month')}>
          ›
        </button>
      </div>
      <div className="cal-grid" role="grid">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <span key={d} className="cal-weekday">
            {t(DAY_SHORT[d])}
          </span>
        ))}
        {cells.map((date, i) => {
          if (!date) return <span key={`pad-${i}`} />
          const st = status(date)
          const felt = dayLogs.some((l) => whose(l) === person.id && l.data.date === date && (l.data.symptoms.length > 0 || l.data.flow))
          const o = st.kind === 'period' ? null : odds(date)
          const fertile = o && o.level !== 'low' ? (o.fromOvulation === 0 ? 'ovulation' : 'fertile') : ''
          const cls = ['cal-day', st.kind ?? '', fertile, date === today ? 'today' : '', st.day === 1 ? 'first' : ''].filter(Boolean).join(' ')
          return (
            <button key={date} className={cls} onClick={() => setOpen(date)} aria-label={`${formatDate(date)}${st.kind ? ` · ${t(KIND_LABEL[st.kind])}` : ''}`}>
              {Number(date.slice(8))}
              {felt && <i className="cal-dot" aria-hidden />}
            </button>
          )
        })}
      </div>
      <div className="cal-legend">
        <span>
          <i className="cal-swatch period" /> {t('Period')}
        </span>
        <span>
          <i className="cal-swatch predicted" /> {t('Predicted')}
        </span>
        <span>
          <i className="cal-swatch pms" /> {t('PMS')}
        </span>
        <span>
          <i className="cal-swatch fertile" /> {t('Fertile')}
        </span>
        <span>
          <i className="cal-dot" /> {t('Feelings logged')}
        </span>
      </div>
      {open && (
        <DaySheet
          date={open}
          person={person}
          mine={mine}
          me={space.me}
          status={status(open)}
          odds={odds(open)}
          length={info.length}
          log={dayLogs.find((l) => whose(l) === person.id && l.data.date === open)}
          onClose={() => setOpen(null)}
          onChanged={onChanged}
        />
      )}
    </section>
  )
}

const LEVEL = { low: 'Low chance', medium: 'Some chance', high: 'High chance' } as const

const KIND_LABEL: Record<NonNullable<ReturnType<typeof dayStatus>['kind']>, string> = {
  period: 'Period',
  predicted: 'Predicted',
  pms: 'PMS',
}

/** One calendar day: what it is, and (up to today) start, end or delete a period there. */
function DaySheet({
  date,
  person,
  mine,
  me,
  status,
  odds,
  length,
  log,
  onClose,
  onChanged,
}: {
  date: string
  person: Member
  mine: boolean
  me: string
  status: ReturnType<typeof dayStatus>
  odds: DayOdds
  length: number
  log: Item<PeriodDayData> | undefined
  onClose: () => void
  onChanged: () => void
}) {
  const today = todayISO()
  const { busy, error, run } = useSubmit()
  const past = date <= today
  const p = status.period

  async function startHere() {
    // A past start: assume the usual length (still going if that reaches today).
    const end = date < today ? addDays(date, length - 1) : null
    const data: PeriodData = { start: date, end: end && end < today ? end : null }
    if (person.id !== me) data.who = person.id
    if (await run(() => api.addItem<PeriodData>('period', data))) {
      onChanged()
      onClose()
    }
  }
  async function endHere() {
    if (p && (await run(() => api.updateItem<PeriodData>(p.id, { ...p.data, end: date })))) {
      onChanged()
      onClose()
    }
  }
  async function remove() {
    if (p && window.confirm(t('Delete this period?')) && (await run(() => api.removeItem(p.id)))) {
      onChanged()
      onClose()
    }
  }

  const what =
    status.kind === 'period'
      ? t('Period · day {n}', { n: status.day ?? 1 })
      : status.kind === 'predicted'
        ? t('Predicted period · day {n}', { n: status.day ?? 1 })
        : status.kind === 'pms'
          ? t('PMS days: the period may start soon')
          : t('No period')

  return (
    <Sheet title={`🌸 ${formatDate(date, today)}`} onClose={onClose}>
      <div className="form">
        <p className="period-big">{mine ? what : `${person.displayName} · ${what}`}</p>
        <div className="odds">
          <div className="odds-tile">
            <span className="odds-label">🩸 {t('Period chance')}</span>
            <strong>{odds.period}%</strong>
            <span className="odds-bar" aria-hidden>
              <span style={{ width: `${odds.period}%` }} />
            </span>
          </div>
          <div className={`odds-tile preg ${odds.level}`}>
            <span className="odds-label">🤰 {t('Pregnancy chance')}</span>
            <strong>
              {odds.pregnancy < 3 ? '<3%' : `~${odds.pregnancy}%`} <small>{t(LEVEL[odds.level])}</small>
            </strong>
            <span className="odds-bar" aria-hidden>
              <span style={{ width: `${Math.min(100, odds.pregnancy * 3)}%` }} />
            </span>
          </div>
        </div>
        {odds.fromOvulation !== null && (
          <p className="muted small">
            {odds.fromOvulation === 0
              ? `🥚 ${t('Likely ovulation day')}`
              : odds.fromOvulation < 0
                ? `🌱 ${t('Fertile window: {n} days before ovulation', { n: -odds.fromOvulation })}`
                : `🌱 ${t('Fertile window: the day after ovulation')}`}
          </p>
        )}
        <p className="field-hint">⚠️ {t('A rough estimate from the logged cycles, for unprotected sex that day. Not a way to prevent or plan pregnancy.')}</p>
        {log && (log.data.symptoms.length > 0 || log.data.flow) && (
          <p className="period-feel-line">
            {log.data.symptoms
              .map((id) => SYMPTOMS.find((s) => s.id === id))
              .filter(Boolean)
              .map((s) => `${s!.emoji} ${t(s!.label)}`)
              .join(' · ')}
            {log.data.flow ? ` · ${t('Flow')}: ${t(FLOWS.find((f) => f.id === log.data.flow)!.label)}` : ''}
          </p>
        )}
        {error && <p className="error">{error}</p>}
        {past && !p && (
          <button className="button primary" onClick={startHere} disabled={busy}>
            🩸 {mine ? t('My period started this day') : t('{name}’s period started this day', { name: person.displayName })}
          </button>
        )}
        {p && date >= p.data.start && p.data.end !== date && past && (
          <button className="button primary" onClick={endHere} disabled={busy}>
            {t('It ended this day')}
          </button>
        )}
        {p && (
          <button className="button danger" onClick={remove} disabled={busy}>
            {t('Delete this period')}
          </button>
        )}
        {!past && <p className="field-hint">{t('Predictions get better with every period you log.')}</p>}
      </div>
    </Sheet>
  )
}
