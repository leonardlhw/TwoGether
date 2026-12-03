import { ShareInChat } from '../../components/ShareInChat'
import { shareDay } from '../../lib/shareChat'
import { useState, type FormEvent } from 'react'
import { CountUp } from '../../lib/motion'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { balances, personTotals, type AccountData } from '../../lib/accounts'
import { formatDate, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { CATEGORIES, formatMoney, INCOME_CATEGORIES, parseAmount, type ExpenseData } from '../../lib/money'
import { useBalanceText, useBalancesShown } from '../../lib/hideMoney'
import { planTotals, sortPlans, type MoneyPlanData } from '../../lib/moneyPlan'
import type { Item, Member, Space } from '../../lib/types'
import { AccountPicker, type AccountsProps } from './AccountsTab'
import { CategoryPicker } from './CategoryPicker'
import { ExpenseSheet, IncomeSheet } from './MoneyScreen'

/** "~RM 50.00", "RM 50.00" or "Not sure yet". */
function planAmount(d: MoneyPlanData, currency: string): string {
  if (d.amount == null) return t('Not sure yet')
  return `${d.approx ? '~' : ''}${formatMoney(d.amount, currency)}`
}

/**
 * Money coming up: what I expect to collect and to spend (amounts can be guesses), what my balance
 * will be after them, and one tap to record each one when it happens. `type` shows only one side.
 */
export function PlansCard(props: { space: Space; accountsProps: AccountsProps; type?: 'in' | 'out'; onRecorded: () => void }) {
  const { space, type } = props
  const { currency } = props.accountsProps
  const plans = useItems<MoneyPlanData>('money_plan')
  const bm = useBalanceText(currency)
  const [shownBal] = useBalancesShown()
  const [editing, setEditing] = useState<Item<MoneyPlanData> | 'new' | null>(null)
  const [doing, setDoing] = useState<Item<MoneyPlanData> | null>(null)
  const me = space.members.find((m) => m.id === space.me)!
  const partner = space.members.find((m) => m.id !== space.me) ?? null
  const all = sortPlans((plans.data ?? []).filter((p) => !type || p.data.type === type))
  const mine = planTotals(all, space.me)
  const today = todayISO()
  const name = (id: string) => (id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? '?'))
  const accountName = (id?: string | null) => props.accountsProps.accounts.find((a) => a.id === id)?.data.name

  // My money now (accounts counted in the total), and roughly what it will be after these.
  const { accounts, expenses, incomes, transfers } = props.accountsProps
  const hasAccounts = accounts.some((a) => a.owner === space.me && !a.data.archived)
  const now = hasAccounts ? personTotals(accounts, balances(accounts, expenses, incomes, transfers), space.me).net : 0
  const after = now + (type === 'out' ? 0 : mine.in) - (type === 'in' ? 0 : mine.out)
  const unsure = (type !== 'out' && mine.inUnsure) || (type !== 'in' && mine.outUnsure)

  async function done() {
    if (doing) await api.removeItem(doing.id).catch(() => undefined)
    plans.reload()
    props.onRecorded()
  }

  const title = type === 'in' ? t('Money to collect') : type === 'out' ? t('Money to spend') : t('Coming up')
  const addLabel = type === 'in' ? t('+ Money to collect') : type === 'out' ? t('+ Money to spend') : t('+ Add')

  return (
    <section className="card plans-card">
      <div className="card-head">
        <h2>🔮 {title}</h2>
        <button className="button small" onClick={() => setEditing('new')}>
          {addLabel}
        </button>
      </div>
      {all.length === 0 ? (
        <p className="muted small">
          {type === 'in'
            ? t('Money someone will pay you, a refund, a bonus… Add it here so you don’t forget, even if you don’t know the exact amount.')
            : type === 'out'
              ? t('Money you will need to pay or pay back soon. Add it here so you don’t forget, even if you don’t know the exact amount.')
              : t('Money you expect to collect or to spend soon, even if you don’t know the exact amount. See what your balance will be after.')}
        </p>
      ) : (
        <>
          {mine.inCount + mine.outCount > 0 && (
            <div className="plan-sums">
              {type !== 'out' && (type || mine.inCount > 0) && (
                <div className="plan-sum in">
                  <span className="muted small">{t('To collect')}</span>
                  <strong>
                    +{mine.inUnsure ? '~' : ''}
                    <CountUp value={mine.in} format={(n) => formatMoney(Math.round(n), currency)} />
                  </strong>
                </div>
              )}
              {type !== 'in' && (type || mine.outCount > 0) && (
                <div className="plan-sum out">
                  <span className="muted small">{t('To spend')}</span>
                  <strong>
                    −{mine.outUnsure ? '~' : ''}
                    <CountUp value={mine.out} format={(n) => formatMoney(Math.round(n), currency)} />
                  </strong>
                </div>
              )}
            </div>
          )}
          {hasAccounts && mine.inCount + mine.outCount > 0 && (
            <p className="plan-after small">
              {t('My money now {now} → after these {after}', { now: bm(now), after: `${unsure && shownBal ? '~' : ''}${bm(after)}` })}
            </p>
          )}
          <ul className="list money-list">
            {all.map((p) => {
              const mineItem = p.owner === space.me
              const late = p.data.due && p.data.due < today
              const sub = [
                p.data.due ? (late ? `⚠️ ${t('Was due {date}', { date: formatDate(p.data.due) })}` : formatDate(p.data.due)) : t('No date'),
                accountName(p.data.accountId),
                !mineItem && name(p.owner),
              ].filter(Boolean)
              return (
                <li key={p.id} className="plan-row">
                  <button className="money-row" onClick={() => mineItem && setEditing(p)} disabled={!mineItem}>
                    <span className="account-icon" aria-hidden>
                      {p.data.type === 'in' ? '💰' : '💸'}
                    </span>
                    <div>
                      <p>
                        {p.data.note || t(p.data.category)}
                        {p.visibility === 'private' && <span className="tag">🔒 {t('Only me')}</span>}
                      </p>
                      <p className={late ? 'small warn-text' : 'muted small'}>{sub.join(' · ')}</p>
                    </div>
                    <span className={p.data.type === 'in' ? 'num plan-in' : 'num'}>
                      {p.data.amount == null ? <span className="muted">{planAmount(p.data, currency)}</span> : `${p.data.type === 'in' ? '+' : '−'}${planAmount(p.data, currency)}`}
                    </span>
                  </button>
                  {mineItem && (
                    <button className="button small plan-done" onClick={() => setDoing(p)} aria-label={p.data.type === 'in' ? t('Got it') : t('Paid')}>
                      ✓<span className="plan-done-text"> {p.data.type === 'in' ? t('Got it') : t('Paid')}</span>
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
      {editing && <PlanSheet item={editing === 'new' ? null : editing} type={type} me={space.me} currency={currency} accounts={accounts} onClose={() => setEditing(null)} onSaved={plans.reload} />}
      {doing && doing.data.type === 'in' && (
        <IncomeSheet
          item={null}
          initial={{ amount: doing.data.amount ?? 0, note: doing.data.note, category: doing.data.category, date: today, accountId: doing.data.accountId ?? null }}
          me={space.me}
          currency={currency}
          used={[]}
          onClose={() => setDoing(null)}
          onSaved={done}
        />
      )}
      {doing && doing.data.type === 'out' && (
        <ExpenseSheet
          item={null}
          initial={{ amount: doing.data.amount ?? 0, note: doing.data.note, category: doing.data.category, date: today, split: 'personal', paidBy: space.me, accountId: doing.data.accountId ?? null } as Partial<ExpenseData>}
          me={me as Member}
          partner={partner}
          currency={currency}
          onClose={() => setDoing(null)}
          onSaved={done}
        />
      )}
    </section>
  )
}

function PlanSheet(props: { item: Item<MoneyPlanData> | null; type?: 'in' | 'out'; me: string; currency: string; accounts: Item<AccountData>[]; onClose: () => void; onSaved: () => void }) {
  const d = props.item?.data
  const [type, setType] = useState<'in' | 'out'>(d?.type ?? props.type ?? 'out')
  const [amount, setAmount] = useState(d?.amount != null ? String(d.amount / 100) : '')
  const [approx, setApprox] = useState(!!d?.approx)
  const [note, setNote] = useState(d?.note ?? '')
  const [category, setCategory] = useState(d?.category ?? 'Other')
  const [due, setDue] = useState(d?.due ?? '')
  const [accountId, setAccountId] = useState<string | null>(d?.accountId ?? null)
  const [hidden, setHidden] = useState(props.item?.visibility === 'private')
  const { busy, error, run, setError } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    const cents = amount.trim() ? parseAmount(amount) : null
    if (amount.trim() && !cents) return setError(t('Enter an amount above zero.'))
    if (!note.trim()) return setError(t('Say what it’s for.'))
    const data: MoneyPlanData = { type, amount: cents, approx: cents != null && approx, note: note.trim(), category: category.trim() || 'Other', due: due || null, accountId }
    const visibility = hidden ? 'private' : 'shared'
    if (await run(() => (props.item ? api.updateItem(props.item.id, data, visibility) : api.addItem('money_plan', data, visibility)))) {
      props.onSaved()
      props.onClose()
    }
  }

  async function remove() {
    if (props.item && window.confirm(t('Delete this?')) && (await run(() => api.removeItem(props.item!.id)))) {
      props.onSaved()
      props.onClose()
    }
  }

  const isIn = type === 'in'
  return (
    <Sheet title={props.item ? t('Edit') : isIn ? t('Money to collect') : t('Money to spend')} onClose={props.onClose}>
      <form className="form" onSubmit={save}>
        {!props.type && (
          <Segmented
            label={t('Type')}
            value={type}
            onChange={setType}
            options={[
              { value: 'in', label: `💰 ${t('To collect')}` },
              { value: 'out', label: `💸 ${t('To spend')}` },
            ]}
          />
        )}
        <Field label={t('What for')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder={isIn ? t('Ali pays me back for the concert') : t('Pay back Mum')} autoFocus={!props.item} />
        <Field
          label={t('Amount ({currency}, optional)', { currency: props.currency })}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          placeholder="50.00"
          hint={amount.trim() ? undefined : t('Not sure? Leave it empty and fill it in later.')}
        />
        {amount.trim() !== '' && (
          <label className="check">
            <input type="checkbox" checked={approx} onChange={(e) => setApprox(e.target.checked)} />
            {t('About this much (not exact)')}
          </label>
        )}
        <CategoryPicker value={category} options={isIn ? INCOME_CATEGORIES : CATEGORIES} used={[]} onChange={setCategory} />
        <Field label={t('When (optional)')} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        <AccountPicker accounts={props.accounts} owner={props.me} value={accountId} onChange={setAccountId} label={isIn ? t('Goes into') : t('Paid from')} spending={!isIn} />
        <label className="check">
          <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
          🔒 {t('Only me')}
        </label>
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {props.item && <ShareInChat share={{ kind: 'money_plan', id: props.item.id, emoji: props.item.data.type === 'in' ? '💰' : '💸', title: props.item.data.note, sub: [props.item.data.amount != null ? `${props.item.data.approx ? '~' : ''}${formatMoney(props.item.data.amount, props.currency)}` : t('Not sure yet'), shareDay(props.item.data.due)].filter(Boolean).join(' · '), tab: 'money' }} />}
        {props.item && (
          <button type="button" className="button danger" onClick={remove} disabled={busy}>
            {t('Delete')}
          </button>
        )}
      </form>
    </Sheet>
  )
}
