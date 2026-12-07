import { ShareInChat } from '../../components/ShareInChat'
import { shareDay } from '../../lib/shareChat'
import { useCallback, useState, type FormEvent } from 'react'
import { CountUp } from '../../lib/motion'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import {
  balance,
  CATEGORIES,
  DEFAULT_BUDGET,
  formatMoney,
  INCOME_CATEGORIES,
  lastMonths,
  monthlyTotals,
  monthSpending,
  parseAmount,
  personMonth,
  SETTLE_UP,
  shiftMonth,
  type BudgetData,
  type ExpenseData,
  type IncomeData,
  type Split,
} from '../../lib/money'
import type { Item, Member, Space } from '../../lib/types'
import { monthLabel, PersonCompare, TrendChart } from './charts'
import { SavingsCard } from './SavingsCard'
import { usePhotoPicker } from '../../components/PhotoPicker'
import { PhotoViewer } from '../../components/PhotoViewer'
import { usePhotoUrl } from '../../lib/photos'
import { takeIntent } from '../../lib/intent'
import { BillsCard } from './BillsCard'
import { DayHead } from '../../components/DayHead'
import { dayGroups, dayTotals } from '../../lib/dayGroups'
import { CategoryPicker } from './CategoryPicker'
import { YearCard } from './YearCard'
import { AccountPicker, AccountsTab, MoneyTotals, TransferSheet, type AccountsProps } from './AccountsTab'
import { PlansCard } from './PlansCard'
import { CategoryPie } from './CategoryPie'
import { VersusCard } from './VersusCard'
import { accountIcon, accountOwnerOf, balances, lastAccount, personTotals, rememberAccount, type AccountData, type TransferData, type WithAccount } from '../../lib/accounts'

type Section = 'overview' | 'spending' | 'income' | 'accounts'

export function MoneyScreen({ space }: { space: Space }) {
  const me = space.members.find((m) => m.id === space.me)!
  const partner = space.members.find((m) => m.id !== space.me) ?? null
  const expenses = useItems<ExpenseData>('expense')
  const budgets = useItems<BudgetData>('budget')
  const budgetItem = budgets.data?.[0] ?? null
  // Fill in anything missing, so an incomplete budget never shows "undefined".
  const budget: BudgetData = { ...DEFAULT_BUDGET, ...budgetItem?.data, currency: budgetItem?.data.currency || DEFAULT_BUDGET.currency }
  const incomes = useItems<IncomeData>('income')
  const list = expenses.data ?? []
  const incomeList = incomes.data ?? []
  const accounts = useItems<AccountData>('account')
  const transfers = useItems<TransferData>('transfer')
  // Opened from Quick add: go straight to adding an expense.
  const [quickExpense] = useState(() => takeIntent('add-expense'))
  const [section, setSection] = useState<Section>(quickExpense ? 'spending' : 'overview')
  const thisMonth = todayISO().slice(0, 7)
  const [month, setMonth] = useState(thisMonth)

  const people = space.members.map((m) => ({
    name: m.id === space.me ? t('Me') : m.displayName,
    ...personMonth(list, incomeList, m.id, month),
  }))

  const accountsProps = { space, currency: budget.currency, accounts: accounts.data ?? [], expenses: list as Item<WithAccount<ExpenseData>>[], incomes: incomeList as Item<WithAccount<IncomeData>>[], transfers: transfers.data ?? [], onChange: () => { accounts.reload(); transfers.reload(); expenses.reload(); incomes.reload() } }

  const accountBalances = balances(accountsProps.accounts, accountsProps.expenses, accountsProps.incomes, accountsProps.transfers)
  const versus = (m: Member) => ({
    member: m,
    ...personMonth(list, incomeList, m.id, month),
    balance: accountsProps.accounts.some((a) => a.owner === m.id) ? personTotals(accountsProps.accounts, accountBalances, m.id).net : null,
  })

  return (
    <>
      <Segmented
        label={t('Money')}
        value={section}
        onChange={setSection}
        options={[
          { value: 'overview', label: t('Overview') },
          { value: 'spending', label: t('Spending') },
          { value: 'income', label: t('Income') },
          { value: 'accounts', label: t('Accounts') },
        ]}
      />

      {section === 'overview' && (
        <>
          {/* Daily glance first (what we have, who owes whom, what's coming), then this month in detail, then the long view. */}
          <MoneyTotals {...accountsProps} onOpen={() => setSection('accounts')} />
          {partner && <BalanceCard list={list} me={me} partner={partner} currency={budget.currency} onChange={expenses.reload} accountsProps={accountsProps} />}
          <PlansCard space={space} accountsProps={accountsProps} onRecorded={() => { expenses.reload(); incomes.reload() }} />
          <div className="month-nav">
            <button className="button small" onClick={() => setMonth(shiftMonth(month, -1))} aria-label={t('Previous month')}>
              ‹
            </button>
            <strong>{monthLabel(month, true)}</strong>
            <button className="button small" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= thisMonth} aria-label={t('Next month')}>
              ›
            </button>
          </div>
          <MonthCard month={month} list={list} budget={budget} budgetItem={budgetItem} budgetReady={!!budgets.data} onBudgetSaved={budgets.reload} />
          <CategoryPie list={list} space={space} month={month} currency={budget.currency} />
          {partner ? (
            <VersusCard me={versus(me)} them={versus(partner)} month={month} currency={budget.currency} />
          ) : (
            <section className="card">
              <h2>{t('Each of us this month')}</h2>
              <PersonCompare people={people} currency={budget.currency} />
              <p className="muted small chart-note">{t('Spending counts what each person paid. Private items are only counted for their owner.')}</p>
            </section>
          )}
          <SavingsCard expenses={list} incomes={incomeList} budget={budget} budgetItem={budgetItem} onSaved={budgets.reload} space={space} />
          <section className="card">
            <h2>{t('Income and spending, last 6 months')}</h2>
            <TrendChart data={monthlyTotals(list, incomeList, lastMonths(`${month}-01`, 6))} currency={budget.currency} />
          </section>
          <YearCard expenses={list} incomes={incomeList} currency={budget.currency} space={space} />
        </>
      )}

      {section === 'spending' && (
        <>
          <AddExpense startOpen={quickExpense} me={me} partner={partner} currency={budget.currency} used={[...new Set(list.map((e) => e.data.category))]} onAdded={expenses.reload} />
          <PlansCard space={space} accountsProps={accountsProps} type="out" onRecorded={expenses.reload} />
          <BillsCard type="expense" space={space} currency={budget.currency} used={[...new Set(list.map((e) => e.data.category))]} />
          <RecentCard list={list} space={space} currency={budget.currency} onChange={expenses.reload} />
        </>
      )}

      {section === 'accounts' && <AccountsTab {...accountsProps} />}

      {section === 'income' && (
        <>
          <AddIncome me={space.me} currency={budget.currency} used={[...new Set(incomeList.map((i) => i.data.category))]} onAdded={incomes.reload} />
          <PlansCard space={space} accountsProps={accountsProps} type="in" onRecorded={incomes.reload} />
          <BillsCard type="income" space={space} currency={budget.currency} used={[...new Set(incomeList.map((i) => i.data.category))]} />
          <IncomeList list={incomeList} space={space} currency={budget.currency} onChange={incomes.reload} />
        </>
      )}
    </>
  )
}

function BalanceCard(props: { list: Item<ExpenseData>[]; me: Member; partner: Member; currency: string; onChange: () => void; accountsProps: AccountsProps }) {
  const { list, me, partner, currency } = props
  const owed = balance(list, me.id, partner.id)
  const { busy, error, run } = useSubmit()
  const [sending, setSending] = useState<'to' | 'from' | null>(null)
  const myAccounts = props.accountsProps.accounts.some((a) => a.owner === me.id && !a.data.archived)

  async function settle() {
    // I owe and have accounts: pay back from one of them (into theirs), like a transfer.
    // They owe and I have accounts: record what they sent me, into one of mine.
    if (myAccounts) {
      setSending(owed < 0 ? 'to' : 'from')
      return
    }
    // The one who owes pays the other back: recorded as a payment "for the other person".
    const data: ExpenseData = {
      amount: Math.abs(owed),
      note: t('Settle up'),
      category: SETTLE_UP,
      paidBy: owed > 0 ? partner.id : me.id,
      split: 'other',
      date: todayISO(),
    }
    if (window.confirm(t('Record that the debt of {amount} is paid back?', { amount: formatMoney(Math.abs(owed), currency) }))) {
      if (await run(() => api.addItem('expense', data))) props.onChange()
    }
  }

  return (
    <section className="card hero">
      {owed === 0 ? (
        <p className="hero-label">{t('All square')}</p>
      ) : (
        <>
          <p className="big-number money">
            <CountUp value={Math.abs(owed)} format={(n) => formatMoney(Math.round(n), currency)} />
          </p>
          <p className="hero-label">
            {owed > 0 ? t('{name} owes you', { name: partner.displayName }) : t('You owe {name}', { name: partner.displayName })}
          </p>
          <button className="button small" onClick={settle} disabled={busy}>
            {t('Settle up')}
          </button>
        </>
      )}
      {error && <p className="error">{error}</p>}
      {sending && <TransferSheet {...props.accountsProps} from={null} toPartner={sending === 'to'} fromPartner={sending === 'from'} amount={Math.abs(owed)} onClose={() => setSending(null)} />}
    </section>
  )
}

function AddExpense(props: { me: Member; partner: Member | null; currency: string; used: string[]; onAdded: () => void; startOpen?: boolean }) {
  const [open, setOpen] = useState(!!props.startOpen)
  const close = useCallback(() => setOpen(false), [])
  return (
    <>
      <button className="button primary" onClick={() => setOpen(true)}>
        {t('+ Add an expense')}
      </button>
      {open && <ExpenseSheet item={null} me={props.me} partner={props.partner} currency={props.currency} used={props.used} onClose={close} onSaved={props.onAdded} />}
    </>
  )
}

/** Add a new expense, or change any part of one (tap it in the list). */
export function ExpenseSheet(props: {
  item: Item<ExpenseData> | null
  /** A new one with some parts filled in already (from a meal: what it was, Food, the day). */
  initial?: Partial<ExpenseData>
  me: Member
  partner: Member | null
  currency: string
  used?: string[]
  onClose: () => void
  onSaved: () => void
}) {
  const { me, partner, item } = props
  const d = item?.data ?? (props.initial as ExpenseData | undefined)
  const mineItem = !item || item.owner === me.id
  const [amount, setAmount] = useState(d?.amount ? String(d.amount / 100) : '')
  const [note, setNote] = useState(d?.note ?? '')
  const [category, setCategory] = useState<string>(d?.category ?? 'Food')
  const [paidBy, setPaidBy] = useState(d?.paidBy ?? me.id)
  const [split, setSplit] = useState<Split>(d?.split ?? 'personal')
  const [date, setDate] = useState(d?.date ?? todayISO())
  const accountList = useItems<AccountData>('account').data ?? []
  const [accountId, setAccountId] = useState<string | null>(item ? ((d as WithAccount<ExpenseData>)?.accountId ?? null) : ((props.initial as WithAccount<ExpenseData> | undefined)?.accountId ?? lastAccount('expense')))
  const [receiptId, setReceiptId] = useState<string | null>(d?.receiptId ?? null)
  const [viewReceipt, setViewReceipt] = useState(false)
  const receipt = usePhotoPicker((ids) => setReceiptId(ids[0] ?? null), { multiple: false, max: 1600 })
  // Seeing each other's spending is the point; hiding one is a choice, and only for my own.
  const [hidden, setHidden] = useState(item?.visibility === 'private')
  const { busy, error, run, setError } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    const cents = parseAmount(amount)
    if (!cents) {
      setError(t('Enter an amount above zero.'))
      return
    }
    const personal = split === 'personal'
    const payer = personal ? item?.owner ?? me.id : paidBy
    // The account belongs to whoever paid: drop it if it's someone else's.
    const acc = accountList.some((a) => a.id === accountId && a.owner === payer) ? accountId : null
    const data: WithAccount<ExpenseData> = { ...item?.data, amount: cents, note: note.trim(), category: category.trim() || 'Other', paidBy: payer, split, date, receiptId, accountId: acc }
    if (acc && payer === me.id) rememberAccount('expense', acc)
    const visibility = personal && hidden && partner ? 'private' : 'shared'
    if (await run(() => (item ? api.updateItem(item.id, data, mineItem ? visibility : undefined) : api.addItem('expense', data, visibility)))) {
      props.onSaved()
      props.onClose()
    }
  }

  async function remove() {
    if (item && window.confirm(t('Delete this expense?')) && (await run(() => api.removeItem(item.id)))) {
      props.onSaved()
      props.onClose()
    }
  }

  const other = partner?.displayName ?? ''
  return (
    <Sheet title={item ? t('Edit expense') : t('Add an expense')} onClose={props.onClose}>
      <form className="form" onSubmit={save}>
        <Field label={t('Amount ({currency})', { currency: props.currency })} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="25.00" required autoFocus={!item} />
        <Field label={t('What for')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder={t('Dinner at the night market')} />
        {category !== SETTLE_UP && <CategoryPicker value={category} options={CATEGORIES} used={props.used ?? []} onChange={setCategory} />}
        {partner && category !== SETTLE_UP && (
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
                  // Only the person who added it can make it private.
                  ...(mineItem ? [{ value: 'personal' as Split, label: t('Just mine') }] : []),
                ]}
              />
            </div>
            {split !== 'personal' && (
              <div className="field">
                <span className="field-label">{t('Who paid')}</span>
                <Segmented
                  label={t('Who paid')}
                  value={paidBy}
                  onChange={setPaidBy}
                  options={[
                    { value: me.id, label: t('Me') },
                    { value: partner.id, label: other },
                  ]}
                />
              </div>
            )}
            {split === 'personal' && (
              <>
                <p className="muted small">{t('Your own spending: {name} owes nothing for it.', { name: other })}</p>
                {mineItem && (
                  <label className="check">
                    <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
                    🔒 {t('Hide this from {name}', { name: other })}
                  </label>
                )}
              </>
            )}
          </>
        )}
        <AccountPicker accounts={accountList} owner={split === 'personal' ? item?.owner ?? me.id : paidBy} value={accountId} onChange={setAccountId} label={t('Paid from')} spending />
        <Field label={t('Date')} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        <div className="field">
          <span className="field-label">🧾 {t('Receipt (optional)')}</span>
          {receiptId ? (
            <div className="receipt-row">
              <ReceiptThumb id={receiptId} onOpen={() => setViewReceipt(true)} />
              <button type="button" className="button small" onClick={receipt.pick} disabled={receipt.busy}>
                {t('Change')}
              </button>
              <button type="button" className="button small" onClick={() => setReceiptId(null)}>
                {t('Remove')}
              </button>
            </div>
          ) : (
            <button type="button" className="button small" onClick={receipt.pick} disabled={receipt.busy}>
              📷 {receipt.busy ? t('Uploading…') : t('Add a receipt photo')}
            </button>
          )}
          {receipt.element}
          {receipt.error && <span className="error">{receipt.error}</span>}
        </div>
        {viewReceipt && receiptId && <PhotoViewer photoIds={[receiptId]} start={0} onClose={() => setViewReceipt(false)} />}
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {item && <ShareInChat share={{ kind: 'expense', id: item.id, emoji: '💸', title: item.data.note || t(item.data.category), sub: `${formatMoney(item.data.amount, props.currency)} · ${shareDay(item.data.date)}`, tab: 'money' }} confirmText={item.visibility === 'private' ? t('This is hidden from {name}. Share it in chat anyway?', { name: other }) : undefined} />}
        {item && (
          <button type="button" className="button danger" onClick={remove} disabled={busy}>
            {t('Delete')}
          </button>
        )}
      </form>
    </Sheet>
  )
}

function MonthCard(props: { month: string; list: Item<ExpenseData>[]; budget: BudgetData; budgetItem: Item<BudgetData> | null; budgetReady: boolean; onBudgetSaved: () => void }) {
  const { budget, month } = props
  const { total } = monthSpending(props.list, month)
  const [editing, setEditing] = useState(false)
  const [limit, setLimit] = useState(budget.monthly ? String(budget.monthly / 100) : '')
  const [currency, setCurrency] = useState(budget.currency)
  const { busy, error, run } = useSubmit()
  const used = budget.monthly ? total / budget.monthly : 0

  async function saveBudget(e: FormEvent) {
    e.preventDefault()
    const data: BudgetData = { ...props.budgetItem?.data, monthly: parseAmount(limit) ?? 0, currency: currency.trim() || DEFAULT_BUDGET.currency }
    const ok = await run(() => (props.budgetItem ? api.updateItem(props.budgetItem.id, data) : api.addItem('budget', data)))
    if (ok) {
      setEditing(false)
      props.onBudgetSaved()
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>💳 {t('Shared spending budget')}</h2>
        <button
          className="button small"
          onClick={() => {
            // Start from what's saved now (it may have loaded, or my partner changed it, since this card appeared).
            if (!editing) {
              const saved = props.budgetItem?.data
              setLimit(saved?.monthly ? String(saved.monthly / 100) : '')
              setCurrency(saved?.currency || DEFAULT_BUDGET.currency)
            }
            setEditing((v) => !v)
          }}
          disabled={!editing && !props.budgetReady}
        >
          {editing ? t('Close') : t('Budget')}
        </button>
      </div>

      {editing && (
        <form className="form inline-form" onSubmit={saveBudget}>
          <Field label={t('Monthly budget for shared spending')} value={limit} onChange={(e) => setLimit(e.target.value)} inputMode="decimal" placeholder="1500" />
          <Field label={t('Currency')} value={currency} onChange={(e) => setCurrency(e.target.value)} maxLength={5} />
          {error && <p className="error">{error}</p>}
          <button className="button primary small" disabled={busy}>
            {t('Save')}
          </button>
        </form>
      )}

      <p className="stat">{formatMoney(total, budget.currency)}</p>
      {budget.monthly > 0 && (
        <>
          <div className="bar" aria-hidden>
            <span className={used >= 1 ? 'over' : used >= 0.8 ? 'warn' : ''} style={{ width: `${Math.min(100, used * 100)}%` }} />
          </div>
          <p className={used >= 0.8 ? 'small warn-text' : 'muted small'}>
            {used >= 1
              ? t('Over budget by {amount}', { amount: formatMoney(total - budget.monthly, budget.currency) })
              : t('{amount} left of {budget}', {
                  amount: formatMoney(budget.monthly - total, budget.currency),
                  budget: formatMoney(budget.monthly, budget.currency),
                })}
          </p>
        </>
      )}
      {total === 0 && <p className="muted small">{t('No shared spending this month.')}</p>}
      {budget.monthly <= 0 && total > 0 && <p className="muted small">{t('Set a monthly budget to see how much is left.')}</p>}
    </section>
  )
}

const PAGE = 30

function RecentCard(props: { list: Item<ExpenseData>[]; space: Space; currency: string; onChange: () => void }) {
  const [shown, setShown] = useState(PAGE)
  const [editing, setEditing] = useState<Item<ExpenseData> | null>(null)
  const close = useCallback(() => setEditing(null), [])
  const all = [...props.list].sort((a, b) => b.data.date.localeCompare(a.data.date) || b.createdAt.localeCompare(a.createdAt))
  const recent = all.slice(0, shown)
  const totals = dayTotals(all, (e) => e.data.date, (e) => e.data.amount)
  const name = (id: string) => (id === props.space.me ? t('Me') : (props.space.members.find((m) => m.id === id)?.displayName ?? '?'))
  const me = props.space.members.find((m) => m.id === props.space.me)!
  const partner = props.space.members.find((m) => m.id !== props.space.me) ?? null
  const used = [...new Set(props.list.map((e) => e.data.category))]
  const accountName = useAccountName()
  const noAccount = useNoAccountTag()
  const hiddenMine = props.list.filter((e) => e.owner === props.space.me && e.visibility === 'private')
  const { busy, run } = useSubmit()

  /** Expenses that were hidden (before, "Just mine" always hid them): let my partner see them. */
  async function showAll() {
    if (await run(async () => {
      for (const e of hiddenMine) await api.updateItem(e.id, e.data, 'shared')
    })) props.onChange()
  }

  return (
    <section className="card">
      {partner && hiddenMine.length > 0 && (
        <div className="hidden-note">
          <p>
            🔒 {hiddenMine.length === 1 ? t('1 of your expenses is hidden from {name}.', { name: partner.displayName }) : t('{n} of your expenses are hidden from {name}.', { n: hiddenMine.length, name: partner.displayName })}
          </p>
          <button className="button primary small" onClick={showAll} disabled={busy}>
            {t('Show them to {name}', { name: partner.displayName })}
          </button>
        </div>
      )}
      <div className="card-head">
        <h2>{t('Recent')}</h2>
        {all.length > 0 && <span className="muted small">{t('Tap one to change it')}</span>}
      </div>
      {recent.length === 0 ? (
        <p className="muted small">{t('Nothing logged yet.')}</p>
      ) : (
        dayGroups(recent, (e) => e.data.date).map((day) => (
          <div key={day.date} className="day-group">
            <DayHead date={day.date} total={formatMoney(totals.get(day.date) ?? 0, props.currency)} />
        <ul className="list money-list">
          {day.items.map((item) => (
            <li key={item.id}>
              <button className="money-row" onClick={() => setEditing(item)}>
                <div>
                  <p>
                    {(item.data as ExpenseData & { billId?: string }).billId && '🔁 '}
                    {item.data.receiptId && '🧾 '}
                    {item.data.note || t(item.data.category)}
                    {noAccount(item)}
                    {item.visibility === 'private' ? (
                      <span className="tag">🔒 {t('Hidden')}</span>
                    ) : (
                      item.data.split === 'personal' && <span className="tag">{t('Just mine')}</span>
                    )}
                  </p>
                  <p className="muted small">
                    {t(item.data.category)} · {t('paid by {name}', { name: name(props.space.members.some((m) => m.id === item.data.paidBy) ? item.data.paidBy : item.owner) })}
                    {item.data.local && ` · ${formatMoney(item.data.local.amount, item.data.local.currency)}`}
                    {accountName((item.data as WithAccount<ExpenseData>).accountId)}
                  </p>
                </div>
                <span className="num">{formatMoney(item.data.amount, props.currency)}</span>
                <span className="chevron" aria-hidden>
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
          </div>
        ))
      )}
      {all.length > shown && (
        <button className="button small" onClick={() => setShown((n) => n + PAGE)}>
          {t('Show more ({n} older)', { n: all.length - shown })}
        </button>
      )}
      {editing && <ExpenseSheet item={editing} me={me} partner={partner} currency={props.currency} used={used} onClose={close} onSaved={props.onChange} />}
    </section>
  )
}

function AddIncome(props: { me: string; currency: string; used: string[]; onAdded: () => void }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  return (
    <>
      <button className="button primary" onClick={() => setOpen(true)}>
        {t('+ Add income')}
      </button>
      {open && <IncomeSheet item={null} me={props.me} currency={props.currency} used={props.used} onClose={close} onSaved={props.onAdded} />}
    </>
  )
}

/** Add income, or change your own (tap it in the list). */
export function IncomeSheet(props: { item: Item<IncomeData> | null; initial?: Partial<WithAccount<IncomeData>>; me: string; currency: string; used: string[]; onClose: () => void; onSaved: () => void }) {
  const { item } = props
  const d = item?.data ?? (props.initial as IncomeData | undefined)
  const [amount, setAmount] = useState(d?.amount ? String(d.amount / 100) : '')
  const [note, setNote] = useState(d?.note ?? '')
  const [category, setCategory] = useState<string>(d?.category ?? 'Salary')
  const [date, setDate] = useState(d?.date ?? todayISO())
  const [isPrivate, setIsPrivate] = useState(item?.visibility === 'private')
  const accountList = useItems<AccountData>('account').data ?? []
  const owner = item?.owner ?? props.me
  const [accountId, setAccountId] = useState<string | null>(item ? ((d as WithAccount<IncomeData>)?.accountId ?? null) : props.initial ? (props.initial.accountId ?? null) : lastAccount('income'))
  const { busy, error, run, setError } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    const cents = parseAmount(amount)
    if (!cents) {
      setError(t('Enter an amount above zero.'))
      return
    }
    const acc = accountList.some((a) => a.id === accountId && a.owner === owner) ? accountId : null
    if (acc) rememberAccount('income', acc)
    const data: WithAccount<IncomeData> = { ...item?.data, amount: cents, note: note.trim(), category: category.trim() || 'Other', date, accountId: acc }
    const visibility = isPrivate ? 'private' : 'shared'
    if (await run(() => (item ? api.updateItem(item.id, data, visibility) : api.addItem('income', data, visibility)))) {
      props.onSaved()
      props.onClose()
    }
  }

  async function remove() {
    if (item && window.confirm(t('Delete this income?')) && (await run(() => api.removeItem(item.id)))) {
      props.onSaved()
      props.onClose()
    }
  }

  return (
    <Sheet title={item ? t('Edit income') : t('Add income')} onClose={props.onClose}>
      <form className="form" onSubmit={save}>
        <Field label={t('Amount ({currency})', { currency: props.currency })} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="2500.00" required autoFocus={!item} />
        <CategoryPicker value={category} options={INCOME_CATEGORIES} used={props.used} onChange={setCategory} />
        <Field label={t('Note (optional)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder={t('November salary')} />
        <AccountPicker accounts={accountList} owner={owner} value={accountId} onChange={setAccountId} label={t('Went into')} />
        <Field label={t('Date')} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        <label className="check">
          <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
          {t('Only me')}
        </label>
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
        {item && item.owner === props.me && <ShareInChat share={{ kind: 'income', id: item.id, emoji: '💰', title: item.data.note || t(item.data.category), sub: `${formatMoney(item.data.amount, props.currency)} · ${shareDay(item.data.date)}`, tab: 'money' }} />}
        {item && (
          <button type="button" className="button danger" onClick={remove} disabled={busy}>
            {t('Delete')}
          </button>
        )}
      </form>
    </Sheet>
  )
}

function IncomeList(props: { list: Item<IncomeData>[]; space: Space; currency: string; onChange: () => void }) {
  const [shown, setShown] = useState(PAGE)
  const [editing, setEditing] = useState<Item<IncomeData> | null>(null)
  const close = useCallback(() => setEditing(null), [])
  const all = [...props.list].sort((a, b) => b.data.date.localeCompare(a.data.date) || b.createdAt.localeCompare(a.createdAt))
  const recent = all.slice(0, shown)
  const totals = dayTotals(all, (e) => e.data.date, (e) => e.data.amount)
  const name = (id: string) => (id === props.space.me ? t('Me') : (props.space.members.find((m) => m.id === id)?.displayName ?? '?'))
  const used = [...new Set(props.list.map((e) => e.data.category))]
  const accountName = useAccountName()
  const noAccount = useNoAccountTag()

  return (
    <section className="card">
      <div className="card-head">
        <h2>{t('Recent')}</h2>
        {all.some((i) => i.owner === props.space.me) && <span className="muted small">{t('Tap yours to change it')}</span>}
      </div>
      {recent.length === 0 ? (
        <p className="muted small">{t('Nothing logged yet.')}</p>
      ) : (
        dayGroups(recent, (e) => e.data.date).map((day) => (
          <div key={day.date} className="day-group">
            <DayHead date={day.date} total={`+${formatMoney(totals.get(day.date) ?? 0, props.currency)}`} className="income-text" />
        <ul className="list money-list">
          {day.items.map((item) => {
            const mine = item.owner === props.space.me
            const body = (
              <>
                <div>
                  <p>
                    {item.data.note || t(item.data.category)}
                    {item.visibility === 'private' && <span className="tag">{t('Only me')}</span>}
                    {noAccount(item)}
                  </p>
                  <p className="muted small">
                    {name(item.owner)} · {t(item.data.category)}
                    {accountName((item.data as WithAccount<IncomeData>).accountId)}
                  </p>
                </div>
                <span className="num income-text">+{formatMoney(item.data.amount, props.currency)}</span>
                {mine && (
                  <span className="chevron" aria-hidden>
                    ›
                  </span>
                )}
              </>
            )
            return (
              <li key={item.id}>
                {mine ? (
                  <button className="money-row" onClick={() => setEditing(item)}>
                    {body}
                  </button>
                ) : (
                  <div className="money-row">{body}</div>
                )}
              </li>
            )
          })}
        </ul>
          </div>
        ))
      )}
      {all.length > shown && (
        <button className="button small" onClick={() => setShown((n) => n + PAGE)}>
          {t('Show more ({n} older)', { n: all.length - shown })}
        </button>
      )}
      {editing && <IncomeSheet item={editing} me={props.space.me} currency={props.currency} used={used} onClose={close} onSaved={props.onChange} />}
    </section>
  )
}

function ReceiptThumb({ id, onOpen }: { id: string; onOpen: () => void }) {
  const url = usePhotoUrl(id)
  return (
    <button type="button" className="receipt-thumb" onClick={onOpen} aria-label={t('View receipt')}>
      {url ? <img src={url} alt="" /> : '🧾'}
    </button>
  )
}

/** " · 🏦 Maybank" for a record tied to an account, or nothing. */
function useAccountName() {
  const accounts = useItems<AccountData>('account').data ?? []
  return (id: string | null | undefined) => {
    const a = id ? accounts.find((x) => x.id === id) : null
    return a ? ` · ${accountIcon(a.data)} ${a.data.name}` : ''
  }
}

/**
 * A "No account" tag for a record that isn't in any account although its owner has accounts: it
 * counts in spending or income, but no balance moves. (People without accounts don't see it.)
 */
function useNoAccountTag() {
  const accounts = useItems<AccountData>('account').data ?? []
  return (item: Item<WithAccount<ExpenseData> | WithAccount<IncomeData>>) =>
    !item.data.accountId && accounts.some((a) => a.owner === accountOwnerOf(item) && !a.data.archived) ? <span className="tag no-account">{t('No account')}</span> : null
}
