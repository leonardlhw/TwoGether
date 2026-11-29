import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { formatDate, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { CATEGORIES, formatMoney, nextBillDate, parseAmount, shiftMonth, type BillData, type Split } from '../../lib/money'
import type { Item, Space } from '../../lib/types'

const IDEAS: { name: string; category: string }[] = [
  { name: 'Rent', category: 'Home' },
  { name: 'Electricity', category: 'Home' },
  { name: 'Internet', category: 'Home' },
  { name: 'Phone bill', category: 'Other' },
  { name: 'Netflix', category: 'Other' },
  { name: 'Spotify', category: 'Other' },
  { name: 'Gym', category: 'Other' },
  { name: 'Insurance', category: 'Other' },
]
export const BILL_IDEAS = IDEAS.map((i) => i.name)

function ordinalDay(n: number) {
  return t('day {n}', { n })
}

/** Monthly bills: added to spending for us on their day every month (by the server), reminded the day before. */
export function BillsCard({ space, currency }: { space: Space; currency: string }) {
  const bills = useItems<BillData>('bill')
  const [editing, setEditing] = useState<Item<BillData> | 'new' | null>(null)
  const close = useCallback(() => setEditing(null), [])
  const today = todayISO()
  const list = [...(bills.data ?? [])].sort((a, b) => a.data.day - b.data.day)
  const monthly = list.filter((b) => b.data.active).reduce((sum, b) => sum + b.data.amount, 0)

  // Opening Money adds any bill that's due today right away (instead of waiting for the server's next check).
  useEffect(() => {
    api.runBills().catch(() => {})
  }, [])

  return (
    <section className="card bills">
      <div className="card-head">
        <h2>🔁 {t('Monthly bills')}</h2>
        <button className="button small" onClick={() => setEditing('new')}>
          + {t('Add')}
        </button>
      </div>
      {list.length === 0 ? (
        <p className="muted small">{t('Rent, phone, Netflix… add them once and they are added to spending every month, with a reminder the day before.')}</p>
      ) : (
        <>
          <ul className="list money-list">
            {list.map((b) => (
              <li key={b.id}>
                <button className={b.data.active ? 'money-row' : 'money-row paused'} onClick={() => setEditing(b)}>
                  <div>
                    <p>
                      {b.data.name}
                      {!b.data.active && <span className="tag">{t('Paused')}</span>}
                      {b.visibility === 'private' && <span className="tag">🔒 {t('Hidden')}</span>}
                    </p>
                    <p className="muted small">
                      {t('Every month on {day}', { day: ordinalDay(b.data.day) })}
                      {b.data.active && ` · ${t('next {date}', { date: formatDate(nextBillDate(b.data.day, b.data.from, today)) })}`}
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
          <p className="muted small">{t('{amount} a month in bills', { amount: formatMoney(monthly, currency) })}</p>
        </>
      )}
      {editing && <BillSheet space={space} item={editing === 'new' ? null : editing} currency={currency} onClose={close} onSaved={bills.reload} />}
    </section>
  )
}

function BillSheet(props: { space: Space; item: Item<BillData> | null; currency: string; onClose: () => void; onSaved: () => void }) {
  const { space, item } = props
  const d = item?.data
  const partner = space.members.find((m) => m.id !== space.me)
  const mine = !item || item.owner === space.me
  const today = todayISO()
  const [name, setName] = useState(d?.name ?? '')
  const [amount, setAmount] = useState(d ? String(d.amount / 100) : '')
  const [category, setCategory] = useState(d?.category ?? 'Home')
  const [day, setDay] = useState(String(d?.day ?? Number(today.slice(8, 10))))
  const [split, setSplit] = useState<Split>(d?.split ?? (partner ? 'equal' : 'personal'))
  const [paidBy, setPaidBy] = useState(d?.paidBy ?? space.me)
  const [active, setActive] = useState(d?.active ?? true)
  const [hidden, setHidden] = useState(item?.visibility === 'private')
  const [startNow, setStartNow] = useState(false)
  const { busy, error, run, setError } = useSubmit()
  const dayN = Math.min(31, Math.max(1, Number(day) || 1))
  const passed = dayN < Number(today.slice(8, 10))

  async function save(e: FormEvent) {
    e.preventDefault()
    const cents = parseAmount(amount)
    if (!name.trim()) return setError(t('Give the bill a name.'))
    if (!cents) return setError(t('Enter an amount above zero.'))
    // A new bill whose day already passed this month starts next month, unless asked to add this month's too.
    const thisMonth = today.slice(0, 7)
    const nextMonth = shiftMonth(thisMonth, 1)
    const from = item ? d!.from : passed && !startNow ? nextMonth : thisMonth
    const personal = split === 'personal'
    const data: BillData = { name: name.trim(), amount: cents, category, day: dayN, split, paidBy: personal ? (item?.owner ?? space.me) : paidBy, active, from }
    const visibility = personal && hidden && partner ? 'private' : 'shared'
    if (await run(() => (item ? api.updateItem(item.id, data, mine ? visibility : undefined) : api.addItem('bill', data, visibility)))) {
      props.onSaved()
      props.onClose()
    }
  }

  async function remove() {
    if (item && window.confirm(t('Delete this monthly bill? Expenses already added stay.')) && (await run(() => api.removeItem(item.id)))) {
      props.onSaved()
      props.onClose()
    }
  }

  return (
    <Sheet title={item ? t('Edit monthly bill') : t('Add a monthly bill')} onClose={props.onClose}>
      <form className="form" onSubmit={save}>
        {!item && (
          <div className="chips">
            {IDEAS.map((i) => (
              <button type="button" key={i.name} className={name === t(i.name) ? 'chip selected' : 'chip'} onClick={() => { setName(t(i.name)); setCategory(i.category) }}>
                {t(i.name)}
              </button>
            ))}
          </div>
        )}
        <Field label={t('Name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t('Rent')} />
        <Field label={t('Amount ({currency})', { currency: props.currency })} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="1200.00" />
        <Field label={t('Day of the month')} type="number" inputMode="numeric" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} hint={t('Short months use their last day.')} />
        <div className="field">
          <span className="field-label">{t('Category')}</span>
          <div className="chips">
            {CATEGORIES.map((c) => (
              <button type="button" key={c} className={c === category ? 'chip selected' : 'chip'} onClick={() => setCategory(c)}>
                {t(c)}
              </button>
            ))}
          </div>
        </div>
        {partner && (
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
        {!item && passed && (
          <label className="check">
            <input type="checkbox" checked={startNow} onChange={(e) => setStartNow(e.target.checked)} />
            {t("Also add this month's (its day has passed)")}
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
