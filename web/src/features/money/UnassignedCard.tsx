import { useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { accountIcon, accountOwnerOf, isEpf, pickable, rememberAccount, unassigned, type WithAccount } from '../../lib/accounts'
import { api } from '../../lib/api'
import { formatDate, todayISO } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { formatMoney, type ExpenseData, type IncomeData } from '../../lib/money'
import { showToast } from '../../lib/toast'
import type { Item } from '../../lib/types'
import type { AccountsProps } from './AccountsTab'

type Rec = Item<WithAccount<ExpenseData>> | Item<WithAccount<IncomeData>>

/**
 * "3 income records this month (RM 4,700) aren't in any account": they count in income and
 * spending, but no balance moved. Tap to put each one in the account it went into or came out of.
 * My partner's show too, just so we both know (only they can pick their own accounts).
 */
export function UnassignedCard(props: AccountsProps) {
  const { space, accounts, currency } = props
  const [open, setOpen] = useState(false)
  const month = todayISO().slice(0, 7)
  const partner = space.members.find((m) => m.id !== space.me) ?? null
  const incomes = unassigned(props.incomes, accounts, space.me, month)
  const spending = unassigned(props.expenses, accounts, space.me, month)
  // My partner's too (the ones I can see): only they can pick their accounts, so it's just to know.
  const theirIncomes = partner ? unassigned(props.incomes, accounts, partner.id, month) : []
  const theirSpending = partner ? unassigned(props.expenses, accounts, partner.id, month) : []
  const mine = incomes.length + spending.length > 0
  const theirs = theirIncomes.length + theirSpending.length > 0
  if (!mine && !theirs && !open) return null

  return (
    <>
      {mine && (
        <button type="button" className="card unassigned-card" onClick={() => setOpen(true)}>
          <span className="unassigned-icon" aria-hidden>
            🧩
          </span>
          <span className="unassigned-text">
            <Lines incomes={incomes} spending={spending} currency={currency} />
            <span className="muted small">{t('Tap to pick their accounts, so your balances are right.')}</span>
          </span>
          <span className="chevron" aria-hidden>
            ›
          </span>
        </button>
      )}
      {theirs && partner && (
        <div className="card unassigned-card theirs">
          <span className="unassigned-icon" aria-hidden>
            🧩
          </span>
          <span className="unassigned-text">
            <strong>{partner.displayName}</strong>
            <Lines incomes={theirIncomes} spending={theirSpending} currency={currency} />
            <span className="muted small">{t('Only {name} can pick accounts for these, so {name}’s balances may be off.', { name: partner.displayName })}</span>
          </span>
        </div>
      )}
      {open && <AssignSheet {...props} incomes={incomes} spending={spending} onClose={() => setOpen(false)} />}
    </>
  )
}

/** "3 income records this month (RM 4,700) aren't in any account", and the same for spending. */
function Lines({ incomes, spending, currency }: { incomes: Rec[]; spending: Rec[]; currency: string }) {
  const sum = (l: Rec[]) => formatMoney(l.reduce((s, r) => s + r.data.amount, 0), currency)
  return (
    <>
      {incomes.length > 0 && (
        <span>
          {incomes.length === 1
            ? t('1 income record this month ({amount}) isn’t in any account', { amount: sum(incomes) })
            : t('{n} income records this month ({amount}) aren’t in any account', { n: incomes.length, amount: sum(incomes) })}
        </span>
      )}
      {spending.length > 0 && (
        <span>
          {spending.length === 1
            ? t('1 spending record this month ({amount}) isn’t in any account', { amount: sum(spending) })
            : t('{n} spending records this month ({amount}) aren’t in any account', { n: spending.length, amount: sum(spending) })}
        </span>
      )}
    </>
  )
}

function AssignSheet(props: AccountsProps & { incomes: Rec[]; spending: Rec[]; onClose: () => void }) {
  const [saving, setSaving] = useState<string | null>(null)
  const [done, setDone] = useState<Set<string>>(new Set())
  const left = (l: Rec[]) => l.filter((r) => !done.has(r.id))
  const groups = [
    { key: 'income' as const, title: `💰 ${t('Income')}`, list: left(props.incomes) },
    { key: 'expense' as const, title: `💸 ${t('Spending')}`, list: left(props.spending) },
  ].filter((g) => g.list.length > 0)

  async function assign(r: Rec, kind: 'income' | 'expense', accountId: string) {
    setSaving(r.id)
    try {
      await api.updateItem(r.id, { ...r.data, accountId })
      rememberAccount(kind, accountId)
      setDone((d) => new Set(d).add(r.id))
      props.onChange()
    } catch {
      showToast(t('Couldn’t save. Try again.'))
    } finally {
      setSaving(null)
    }
  }

  return (
    <Sheet title={`🧩 ${t('Pick their accounts')}`} onClose={props.onClose} dirty={false}>
      <div className="form">
        {groups.length === 0 ? (
          <p className="muted">✅ {t('All of this month’s records are in an account.')}</p>
        ) : (
          <p className="muted small">{t('Tap the account each one went into or came out of. Its balance updates right away.')}</p>
        )}
        {groups.map((g) => (
          <section key={g.key} className="assign-group">
            <h3>{g.title}</h3>
            <ul className="list assign-list">
              {g.list.map((r) => {
                const choices = pickable(props.accounts, accountOwnerOf(r), null).filter((a) => !a.data.archived && (g.key === 'income' || !isEpf(a.data)))
                return (
                  <li key={r.id} className="assign-row">
                    <div className="assign-head">
                      <span>
                        {r.data.note || t(r.data.category)}
                        <span className="muted small"> · {formatDate(r.data.date)}</span>
                      </span>
                      <strong className={g.key === 'income' ? 'num income-text' : 'num'}>
                        {g.key === 'income' ? '+' : ''}
                        {formatMoney(r.data.amount, props.currency)}
                      </strong>
                    </div>
                    <div className="chips">
                      {choices.map((a) => (
                        <button key={a.id} type="button" className="chip" disabled={saving !== null} onClick={() => assign(r, g.key, a.id)}>
                          {accountIcon(a.data)} {a.data.name}
                        </button>
                      ))}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
        <button type="button" className="button" onClick={props.onClose}>
          {groups.length === 0 ? t('Done') : t('Later')}
        </button>
      </div>
    </Sheet>
  )
}
