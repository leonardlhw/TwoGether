import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { formatDate, todayISO } from '../../lib/dates'
import { useFolded } from '../../lib/folded'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import {
  billRepeat,
  billType,
  CATEGORIES,
  formatMoney,
  INCOME_CATEGORIES,
  monthlyAmount,
  nextRecurringDate,
  parseAmount,
  shiftMonth,
  type BillData,
  type Split,
} from '../../lib/money'
import type { Item, Space } from '../../lib/types'
import { DAY_SHORT } from '../bucket/bucketDays'
import { CategoryPicker } from './CategoryPicker'
import { AccountPicker } from './AccountsTab'
import type { AccountData } from '../../lib/accounts'

type Kind = 'expense' | 'income'

const IDEAS: Record<Kind, { name: string; category: string; weekly?: number[] }[]> = {
  expense: [
    { name: 'Rent', category: 'Home' },
    { name: 'Electricity', category: 'Home' },
    { name: 'Internet', category: 'Home' },
    { name: 'Phone bill', category: 'Other' },
    { name: 'Netflix', category: 'Other' },
    { name: 'Spotify', category: 'Other' },
    { name: 'Gym', category: 'Other' },
    { name: 'Insurance', category: 'Other' },
    { name: 'Lunch', category: 'Food', weekly: [1, 2, 3, 4, 5] },
    { name: 'Weekend date', category: 'Dates', weekly: [0, 6] },
    { name: 'Weekly groceries', category: 'Groceries', weekly: [0] },
  ],
  income: [
    { name: 'Salary', category: 'Salary' },
    { name: 'Allowance', category: 'Allowance' },
    { name: 'Part-time', category: 'Part-time', weekly: [6] },
    { name: 'Rental income', category: 'Other' },
  ],
}
export const BILL_IDEAS = [...IDEAS.expense, ...IDEAS.income].map((i) => i.name)

const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const RECURRING_WORDS = DAY_LONG

const WEEK_PRESETS: { label: string; days: number[] }[] = [
  { label: 'Every day', days: [0, 1, 2, 3, 4, 5, 6] },
  { label: 'Weekdays', days: [1, 2, 3, 4, 5] },
  { label: 'Weekends', days: [0, 6] },
]
export const WEEK_PRESET_LABELS = WEEK_PRESETS.map((p) => p.label)

const sameDays = (a: number[], b: number[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join()
const dayOfWeek = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay()
const tomorrowOf = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

/** "Every month on day 10", "Every weekday", "Every Sunday", "Every week: Mon, Thu". */
export function scheduleLabel(b: BillData): string {
  if (billRepeat(b) === 'monthly') return t('Every month on {day}', { day: t('day {n}', { n: b.day }) })
  const days = b.weekdays ?? []
  if (days.length === 7) return t('Every day')
  if (sameDays(days, [1, 2, 3, 4, 5])) return t('Every weekday')
  if (sameDays(days, [0, 6])) return t('Every weekend')
  if (days.length === 1) return t('Every {day}', { day: t(DAY_LONG[days[0]]) })
  return t('Every week: {days}', { days: [...days].sort().map((d) => t(DAY_SHORT[d])).join(', ') })
}

/**
 * Recurring spending (rent, lunch every weekday…) or income (salary on the 25th, part-time every
 * Saturday): the server adds them on their days by itself. Monthly spending is reminded the day before.
 */
export function BillsCard({ type, space, currency, used }: { type: Kind; space: Space; currency: string; used: string[] }) {
  const bills = useItems<BillData>('bill')
  // Records already added today: their next date is after today.
  const records = useItems<{ billId?: string; date: string }>(type)
  const doneToday = new Set((records.data ?? []).filter((r) => r.data.billId && r.data.date === todayISO()).map((r) => r.data.billId))
  const [editing, setEditing] = useState<Item<BillData> | 'new' | null>(null)
  const close = useCallback(() => setEditing(null), [])
  const today = todayISO()
  const list = (bills.data ?? [])
    .filter((b) => billType(b.data) === type)
    .map((b) => ({ b, next: b.data.active ? nextRecurringDate(b.data, doneToday.has(b.id) ? tomorrowOf(today) : today) : null }))
    .sort((x, y) => Number(!x.b.data.active) - Number(!y.b.data.active) || (x.next ?? '').localeCompare(y.next ?? ''))
  const active = list.filter(({ b }) => b.data.active)
  const monthly = active.reduce((sum, { b }) => sum + monthlyAmount(b.data), 0)
  const soonest = active.find((x) => x.next)
  // Folded by default, so the real records show first; this phone remembers if I open it.
  const [open, setOpen] = useFolded(`bills.${type}`)

  // Opening Money adds anything due today right away (instead of waiting for the server's next check).
  useEffect(() => {
    if (type === 'expense') api.runBills().catch(() => {})
  }, [type])

  return (
    <section className={open ? 'card bills open' : 'card bills'}>
      <div className="card-head">
        <button type="button" className="fold-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <h2>🔁 {type === 'income' ? t('Recurring income') : t('Recurring spending')}</h2>
          {active.length > 0 && <span className="fold-count">{active.length}</span>}
          <span className="fold-chevron" aria-hidden>
            ›
          </span>
        </button>
        <button className="button small" onClick={() => setEditing('new')}>
          + {t('Add')}
        </button>
      </div>
      {!open ? (
        list.length > 0 && (
          <button type="button" className="fold-summary muted small" onClick={() => setOpen(true)}>
            {active.length > 0 ? t('About {amount} a month', { amount: formatMoney(monthly, currency) }) : t('All paused')}
            {soonest && ` · ${t('next {date}', { date: `${soonest.b.data.name}, ${formatDate(soonest.next!)}` })}`}
          </button>
        )
      ) : list.length === 0 ? (
        <p className="muted small">
          {type === 'income'
            ? t('Salary on the 25th, part-time every Saturday… add it once and it’s recorded for you on its days.')
            : t('Rent every month, lunch every weekday, a date every weekend… add it once and it’s recorded for you on its days.')}
        </p>
      ) : (
        <>
          <ul className="list money-list">
            {list.map(({ b, next }) => (
              <li key={b.id}>
                <button className={b.data.active ? 'money-row' : 'money-row paused'} onClick={() => setEditing(b)}>
                  <div>
                    <p>
                      {b.data.name}
                      {!b.data.active && <span className="tag">{t('Paused')}</span>}
                      {b.visibility === 'private' && <span className="tag">🔒 {t('Hidden')}</span>}
                    </p>
                    <p className="muted small">
                      {scheduleLabel(b.data)} · {t(b.data.category)}
                      {next && ` · ${t('next {date}', { date: formatDate(next) })}`}
                    </p>
                  </div>
                  <span className="num">{formatMoney(b.data.amount, currency)}</span>
                  <span className="chevron" aria-hidden>
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="muted small">{t('About {amount} a month', { amount: formatMoney(monthly, currency) })}</p>
        </>
      )}
      {editing && <BillSheet type={type} space={space} item={editing === 'new' ? null : editing} currency={currency} used={used} onClose={close} onSaved={bills.reload} />}
    </section>
  )
}

function BillSheet(props: { type: Kind; space: Space; item: Item<BillData> | null; currency: string; used: string[]; onClose: () => void; onSaved: () => void }) {
  const { space, item, type } = props
  const d = item?.data
  const income = type === 'income'
  const partner = space.members.find((m) => m.id !== space.me)
  const mine = !item || item.owner === space.me
  const today = todayISO()
  const [name, setName] = useState(d?.name ?? '')
  const [amount, setAmount] = useState(d ? String(d.amount / 100) : '')
  const [category, setCategory] = useState(d?.category ?? (income ? 'Salary' : 'Home'))
  const [repeat, setRepeat] = useState<'monthly' | 'weekly'>(d ? billRepeat(d) : 'monthly')
  const [day, setDay] = useState(String(d?.day ?? Number(today.slice(8, 10))))
  const [weekdays, setWeekdays] = useState<number[]>(d?.weekdays ?? [dayOfWeek(today)])
  const [split, setSplit] = useState<Split>(d?.split ?? (partner && !income ? 'equal' : 'personal'))
  const [paidBy, setPaidBy] = useState(d?.paidBy ?? space.me)
  const [active, setActive] = useState(d?.active ?? true)
  const [hidden, setHidden] = useState(item?.visibility === 'private')
  const [startNow, setStartNow] = useState(false)
  const accountList = useItems<AccountData>('account').data ?? []
  const [accountId, setAccountId] = useState<string | null>((d as (BillData & { accountId?: string | null }) | undefined)?.accountId ?? null)
  const { busy, error, run, setError } = useSubmit()
  const dayN = Math.min(31, Math.max(1, Number(day) || 1))
  const passed = dayN < Number(today.slice(8, 10))
  const todayFits = weekdays.includes(dayOfWeek(today))
  // A new one, or one switched to this schedule, whose day is already here or gone: add it now too?
  const askStartNow = repeat === 'monthly' ? (!item || billRepeat(d!) !== 'monthly') && passed : (!item || billRepeat(d!) !== 'weekly') && todayFits

  function toggleDay(n: number) {
    setWeekdays((w) => (w.includes(n) ? w.filter((x) => x !== n) : [...w, n].sort()))
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const cents = parseAmount(amount)
    if (!name.trim()) return setError(t('Give it a name.'))
    if (!cents) return setError(t('Enter an amount above zero.'))
    if (repeat === 'weekly' && !weekdays.length) return setError(t('Pick at least one day.'))
    const thisMonth = today.slice(0, 7)
    // Monthly: a new one whose day already passed starts next month, unless asked to add this month's too.
    const from = item && billRepeat(d!) === 'monthly' ? d!.from : passed && !startNow ? shiftMonth(thisMonth, 1) : thisMonth
    // Weekly: never go back and fill in past weeks; start today (if asked) or tomorrow.
    const start =
      item && billRepeat(d!) === 'weekly' ? (d!.start && d!.start > today ? d!.start : today) : todayFits && startNow ? today : tomorrowOf(today)
    const personal = income || split === 'personal'
    const payer = personal ? (item?.owner ?? space.me) : paidBy
    const acc = accountList.some((a) => a.id === accountId && a.owner === payer) ? accountId : null
    const data: BillData & { accountId: string | null } = {
      accountId: acc,
      name: name.trim(),
      amount: cents,
      category: category.trim() || 'Other',
      type,
      repeat,
      day: dayN,
      weekdays: repeat === 'weekly' ? weekdays : [],
      start,
      split: income ? 'personal' : split,
      paidBy: payer,
      active,
      from,
    }
    const visibility = personal && hidden && partner ? 'private' : 'shared'
    if (await run(() => (item ? api.updateItem(item.id, data, mine ? visibility : undefined) : api.addItem('bill', data, visibility)))) {
      props.onSaved()
      props.onClose()
    }
  }

  async function remove() {
    if (item && window.confirm(t('Delete this recurring record? Ones already added stay.')) && (await run(() => api.removeItem(item.id)))) {
      props.onSaved()
      props.onClose()
    }
  }

  return (
    <Sheet title={item ? (income ? t('Edit recurring income') : t('Edit recurring spending')) : income ? t('Add recurring income') : t('Add recurring spending')} onClose={props.onClose}>
      <form className="form" onSubmit={save}>
        {!item && (
          <div className="chips">
            {IDEAS[type].map((i) => (
              <button
                type="button"
                key={i.name}
                className={name === t(i.name) ? 'chip selected' : 'chip'}
                onClick={() => {
                  setName(t(i.name))
                  setCategory(i.category)
                  if (i.weekly) {
                    setRepeat('weekly')
                    setWeekdays(i.weekly)
                  } else setRepeat('monthly')
                }}
              >
                {t(i.name)}
              </button>
            ))}
          </div>
        )}
        <Field label={t('Name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={income ? t('Salary') : t('Rent')} />
        <Field label={t('Amount ({currency})', { currency: props.currency })} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder={income ? '3500.00' : '1200.00'} />
        <div className="field">
          <span className="field-label">{t('Repeats')}</span>
          <Segmented
            label={t('Repeats')}
            value={repeat}
            onChange={setRepeat}
            options={[
              { value: 'monthly', label: t('Every month') },
              { value: 'weekly', label: t('Every week') },
            ]}
          />
        </div>
        {repeat === 'monthly' ? (
          <Field label={t('Day of the month')} type="number" inputMode="numeric" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} hint={t('Short months use their last day.')} />
        ) : (
          <div className="field">
            <span className="field-label">{t('On these days')}</span>
            <div className="chips">
              {WEEK_PRESETS.map((p) => (
                <button type="button" key={p.label} className={sameDays(p.days, weekdays) ? 'chip selected' : 'chip'} onClick={() => setWeekdays(p.days)}>
                  {t(p.label)}
                </button>
              ))}
            </div>
            <div className="weekday-picker" role="group" aria-label={t('On these days')}>
              {DAY_SHORT.map((label, n) => (
                <button type="button" key={label} className={weekdays.includes(n) ? 'chip selected' : 'chip'} aria-pressed={weekdays.includes(n)} onClick={() => toggleDay(n)}>
                  {t(label)}
                </button>
              ))}
            </div>
            <p className="muted small">{scheduleLabel({ ...(d ?? ({} as BillData)), repeat: 'weekly', weekdays })}</p>
          </div>
        )}
        <CategoryPicker value={category} options={income ? INCOME_CATEGORIES : CATEGORIES} used={props.used} onChange={setCategory} />
        <AccountPicker accounts={accountList} owner={income || split === 'personal' ? (item?.owner ?? space.me) : paidBy} value={accountId} onChange={setAccountId} label={income ? t('Went into') : t('Paid from')} spending={!income} />
        {partner && !income && (
          <>
            <div className="field">
              <span className="field-label">{t('Split')}</span>
              <Segmented
                label={t('Split')}
                value={split}
                onChange={setSplit}
                options={[
                  { value: 'equal', label: t('Half each') },
                  { value: 'other', label: t('For them') },
                  ...(mine ? [{ value: 'personal' as Split, label: t('Just mine') }] : []),
                ]}
              />
            </div>
            {split !== 'personal' ? (
              <div className="field">
                <span className="field-label">{t('Who pays')}</span>
                <Segmented label={t('Who pays')} value={paidBy} onChange={setPaidBy} options={[{ value: space.me, label: t('Me') }, { value: partner.id, label: partner.displayName }]} />
              </div>
            ) : (
              mine && (
                <label className="check">
                  <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
                  🔒 {t('Hide this from {name}', { name: partner.displayName })}
                </label>
              )
            )}
          </>
        )}
        {partner && income && mine && (
          <label className="check">
            <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
            {t('Only me')}
          </label>
        )}
        {askStartNow && (
          <label className="check">
            <input type="checkbox" checked={startNow} onChange={(e) => setStartNow(e.target.checked)} />
            {repeat === 'monthly' ? t("Also add this month's (its day has passed)") : t("Also add today's")}
          </label>
        )}
        {item && (
          <label className="check">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            {t('Active (untick to pause)')}
          </label>
        )}
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {item && (
          <button type="button" className="button danger" onClick={remove} disabled={busy}>
            {t('Delete')}
          </button>
        )}
      </form>
    </Sheet>
  )
}
