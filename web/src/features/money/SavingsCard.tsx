import { useEffect, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { todayISO } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { DEFAULT_BUDGET, formatMoney, parseAmount, personMonth, savingsHistory, shiftMonth, savingsStreak, type BudgetData, type ExpenseData, type IncomeData } from '../../lib/money'
import { celebrate, CountUp } from '../../lib/motion'
import type { Item, Space } from '../../lib/types'
import { savingShares } from '../../lib/moneyPlan'
import { monthLabel } from './charts'

const CELEBRATED_KEY = 'twogether.savingsCelebrated'

/** Our monthly savings goal: this month's progress, and whether we hit it in each recent month. */
export function SavingsCard(props: {
  expenses: Item<ExpenseData>[]
  incomes: Item<IncomeData>[]
  budget: BudgetData
  budgetItem: Item<BudgetData> | null
  onSaved: () => void
  space: Space
}) {
  const [editing, setEditing] = useState(false)
  const goal = props.budget.savingsGoal ?? 0
  const currency = props.budget.currency
  const thisMonth = todayISO().slice(0, 7)
  const history = savingsHistory(props.expenses, props.incomes, goal, thisMonth, 6)
  const now = history[history.length - 1]
  const streak = savingsStreak(history)
  const [picked, setPicked] = useState(thisMonth)
  const progress = goal > 0 ? Math.max(0, Math.min(1, now.saved / goal)) : 0
  const daysLeft = (() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate()
  })()

  // The first time we reach this month's goal: a little party (once per month, per phone).
  useEffect(() => {
    if (goal <= 0 || now.status !== 'hit') return
    try {
      if (localStorage.getItem(CELEBRATED_KEY) === thisMonth) return
      localStorage.setItem(CELEBRATED_KEY, thisMonth)
    } catch {
      return
    }
    celebrate(['🐷', '💰', '🎉', '✨'], null, 30)
  }, [goal, now.status, thisMonth])

  return (
    <section className="card savings">
      <div className="card-head">
        <h2>🐷 {t('Our savings goal')}</h2>
        {goal > 0 && (
          <button className="button small" onClick={() => setEditing(true)}>
            {t('Edit')}
          </button>
        )}
      </div>

      {goal <= 0 ? (
        <>
          <p className="muted small">{t('Set how much you want to save together each month. We work it out from both of your income minus spending.')}</p>
          <button className="button primary" onClick={() => setEditing(true)}>
            🎯 {t('Set our savings goal')}
          </button>
        </>
      ) : (
        <>
          <p className="savings-now">
            <strong className={now.saved < 0 ? 'negative' : undefined}>
              <CountUp value={now.saved} format={(n) => formatMoney(Math.round(n), currency)} />
            </strong>{' '}
            <span className="muted">
              {now.saved < 0 ? t('this month · more spent than came in') : t('saved of {goal} this month', { goal: formatMoney(goal, currency) })}
            </span>
          </p>
          <div className="progress savings-bar">
            <span className={now.status === 'hit' ? 'hit' : undefined} style={{ width: `${progress * 100}%` }} />
          </div>
          <p className="small">
            {now.status === 'hit'
              ? `🎉 ${t('Goal reached this month!')}`
              : now.income === 0 && now.spent > 0
                ? `💡 ${t('No income added this month yet. Add it in Income to see what you saved.')}`
                : t('{amount} to go · {n} days left', { amount: formatMoney(Math.max(0, goal - now.saved), currency), n: daysLeft })}
          </p>

          <div className="savings-months" role="list" aria-label={t('Last 6 months')}>
            {history.map((m) => (
              <button
                key={m.month}
                role="listitem"
                className={`savings-month is-${m.status}${props.space.members.length > 1 && m.month === picked ? ' picked' : ''}`}
                title={`${monthLabel(m.month, true)}: ${formatMoney(m.saved, currency)}`}
                onClick={() => setPicked(m.month)}
                aria-pressed={m.month === picked}
              >
                <span className="savings-mark" aria-hidden>
                  {m.status === 'hit' ? '✅' : m.status === 'missed' ? '❌' : m.status === 'progress' ? '⏳' : '·'}
                </span>
                <span className="savings-label">{monthLabel(m.month)}</span>
                <span className="savings-amount">{m.status === 'empty' ? '–' : shortMoney(m.saved)}</span>
              </button>
            ))}
          </div>
          <p className="muted small">
            {streak > 1
              ? `🔥 ${t('{n} months in a row!', { n: streak })}`
              : streak === 1
                ? `🔥 ${t('Hit last time. Keep it going!')}`
                : t('Saved = both of our income minus all spending (settling up does not count).')}
          </p>
        </>
      )}

      {props.space.members.length > 1 && <WhoSaved space={props.space} expenses={props.expenses} incomes={props.incomes} month={picked} currency={currency} onMonth={setPicked} thisMonth={thisMonth} />}

      {editing && <GoalSheet budget={props.budget} item={props.budgetItem} onClose={() => setEditing(false)} onSaved={props.onSaved} />}
    </section>
  )
}

/** How much each of us put into one month's saving (own income minus what we paid), and the share. */
function WhoSaved(props: { space: Space; expenses: Item<ExpenseData>[]; incomes: Item<IncomeData>[]; month: string; currency: string; onMonth: (m: string) => void; thisMonth: string }) {
  const { space, month, currency } = props
  const people = space.members.map((m) => ({ id: m.id, ...personMonth(props.expenses, props.incomes, m.id, month) }))
  const shares = savingShares(people)
  const total = shares.reduce((s, p) => s + p.saved, 0)
  const name = (id: string) => (id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? '?'))
  return (
    <div className="who-saved">
      <div className="who-saved-head">
        <button className="icon-button" onClick={() => props.onMonth(shiftMonth(month, -1))} aria-label={t('Previous month')}>
          ‹
        </button>
        <p className="small">
          <strong>{t('Who saved it · {month}', { month: monthLabel(month, true) })}</strong>
          <span className="muted"> · {t('{amount} together', { amount: formatMoney(total, currency) })}</span>
        </p>
        <button className="icon-button" onClick={() => props.onMonth(shiftMonth(month, 1))} disabled={month >= props.thisMonth} aria-label={t('Next month')}>
          ›
        </button>
      </div>
      {shares.map((p) => (
        <div key={p.id} className="who-saved-row">
          <span className="who-saved-name">{name(p.id)}</span>
          <span className="hbar" aria-hidden>
            <span className={p.id === space.me ? 'me' : 'them'} style={{ width: `${p.pct}%` }} />
          </span>
          <span className={p.saved < 0 ? 'num negative' : 'num'}>
            {formatMoney(p.saved, currency)} <span className="muted">{p.saved < 0 ? t('overspent') : `${p.pct}%`}</span>
          </span>
        </div>
      ))}
      <p className="muted small">{t('Each person’s income minus what they paid.')}</p>
    </div>
  )
}

/** 1,250 → "1.3k" so six months fit on a phone. */
function shortMoney(cents: number): string {
  const v = cents / 100
  const sign = v < 0 ? '−' : ''
  const a = Math.abs(v)
  return sign + (a >= 1000 ? `${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}k` : String(Math.round(a)))
}

function GoalSheet(props: { budget: BudgetData; item: Item<BudgetData> | null; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState(props.budget.savingsGoal ? String(props.budget.savingsGoal / 100) : '')
  const { busy, error, run, setError } = useSubmit()

  async function save(e: FormEvent, clear = false) {
    e.preventDefault()
    const cents = clear ? 0 : parseAmount(amount)
    if (!clear && !cents) return setError(t('Enter an amount above zero.'))
    const data: BudgetData = { ...DEFAULT_BUDGET, ...props.item?.data, currency: props.budget.currency, savingsGoal: cents ?? 0 }
    if (await run(() => (props.item ? api.updateItem(props.item.id, data) : api.addItem('budget', data)))) {
      props.onSaved()
      props.onClose()
    }
  }

  return (
    <Sheet title={t('Our savings goal')} onClose={props.onClose}>
      <form className="form" onSubmit={save}>
        <Field
          label={t('We want to save each month ({currency})', { currency: props.budget.currency })}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          placeholder="1000"
          autoFocus
        />
        <p className="muted small">{t('Saved = both of our income minus all spending (settling up does not count).')}</p>
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {props.budget.savingsGoal ? (
          <button type="button" className="button danger" onClick={(e) => save(e as unknown as FormEvent, true)} disabled={busy}>
            {t('Remove the goal')}
          </button>
        ) : null}
      </form>
    </Sheet>
  )
}
