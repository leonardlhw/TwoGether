import { useCallback, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import {
  ACCOUNT_TYPES,
  accountIcon,
  balances,
  isCredit,
  movements,
  personTotals,
  pickable,
  type AccountData,
  type TransferData,
  type WithAccount,
} from '../../lib/accounts'
import { api } from '../../lib/api'
import { formatDate, todayISO } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { CountUp } from '../../lib/motion'
import { formatMoney, parseAmount, type ExpenseData, type IncomeData } from '../../lib/money'
import type { Item, Space } from '../../lib/types'
import { CategoryPicker } from './CategoryPicker'

export interface AccountsProps {
  space: Space
  currency: string
  accounts: Item<AccountData>[]
  expenses: Item<WithAccount<ExpenseData>>[]
  incomes: Item<WithAccount<IncomeData>>[]
  transfers: Item<TransferData>[]
  onChange: () => void
}

/** Where our money is: each account's balance, each of us, and both together. */
export function AccountsTab(props: AccountsProps) {
  const { space, currency, accounts } = props
  const [adding, setAdding] = useState(false)
  const [moving, setMoving] = useState(false)
  const [open, setOpen] = useState<Item<AccountData> | null>(null)
  const bal = balances(accounts, props.expenses, props.incomes, props.transfers)
  const people = [...space.members].sort((a) => (a.id === space.me ? -1 : 1))
  const live = accounts.filter((a) => !a.data.archived)
  const close = useCallback(() => setOpen(null), [])

  return (
    <>
      <MoneyTotals {...props} />
      <div className="row-buttons">
        <button className="button primary" onClick={() => setAdding(true)}>
          {t('+ Add an account')}
        </button>
        {live.some((a) => a.owner === space.me) && live.length > 1 && (
          <button className="button" onClick={() => setMoving(true)}>
            ⇄ {t('Transfer')}
          </button>
        )}
      </div>
      {people.map((m) => {
        const mine = live.filter((a) => a.owner === m.id)
        const mineSelf = m.id === space.me
        if (!mine.length && !mineSelf) return null
        return (
          <section className="card" key={m.id}>
            <div className="card-head">
              <h2>{mineSelf ? t('My accounts') : t('{name}’s accounts', { name: m.displayName })}</h2>
              <span className="num">{formatMoney(personTotals(accounts, bal, m.id).net, currency)}</span>
            </div>
            {mine.length === 0 ? (
              <p className="muted small">{t('Add your bank, cards, e-wallets and cash to see how much you have.')}</p>
            ) : (
              <ul className="list money-list">
                {mine.map((a) => {
                  const b = bal.get(a.id) ?? 0
                  return (
                    <li key={a.id}>
                      <button className="money-row account-row" onClick={() => setOpen(a)}>
                        <span className="account-icon" aria-hidden>
                          {accountIcon(a.data)}
                        </span>
                        <div>
                          <p>
                            {a.data.name}
                            {a.visibility === 'private' && <span className="tag">🔒 {t('Only me')}</span>}
                          </p>
                          <p className="muted small">{t(a.data.type)}</p>
                        </div>
                        <span className={b < 0 ? 'num warn-text' : 'num'}>
                          {isCredit(a.data) && b < 0 ? t('owe {amount}', { amount: formatMoney(-b, currency) }) : formatMoney(b, currency)}
                        </span>
                        <span className="chevron" aria-hidden>
                          ›
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )
      })}
      {adding && <AccountSheet item={null} space={space} currency={currency} used={accounts.map((a) => a.data.type)} onClose={() => setAdding(false)} onSaved={props.onChange} />}
      {moving && <TransferSheet {...props} from={null} onClose={() => setMoving(false)} />}
      {open && <AccountDetail {...props} account={accounts.find((a) => a.id === open.id) ?? open} balance={bal.get(open.id) ?? 0} onClose={close} />}
    </>
  )
}

/** "Our money": both of us together, then each of us. Also shown on the Overview. */
export function MoneyTotals(props: AccountsProps & { onOpen?: () => void }) {
  const { space, currency, accounts } = props
  if (accounts.length === 0) return null
  const bal = balances(accounts, props.expenses, props.incomes, props.transfers)
  const people = [...space.members].sort((a) => (a.id === space.me ? -1 : 1)).map((m) => ({ m, ...personTotals(accounts, bal, m.id) }))
  const total = people.reduce((s, p) => s + p.net, 0)
  const most = Math.max(1, ...people.map((p) => Math.abs(p.net)))
  const body = (
    <>
      <p className="hero-label">{people.length > 1 ? t('Our money') : t('My money')}</p>
      <p className="big-number money">
        <CountUp value={total} format={(n) => formatMoney(Math.round(n), currency)} />
      </p>
      {people.length > 1 && (
        <ul className="bars money-people">
          {people.map((p) => (
            <li key={p.m.id}>
              <span>{p.m.id === space.me ? t('Me') : p.m.displayName}</span>
              <span className="bar" aria-hidden>
                <span className={p.net < 0 ? 'over' : ''} style={{ width: `${(Math.abs(p.net) / most) * 100}%` }} />
              </span>
              <span className="num">{formatMoney(p.net, currency)}</span>
            </li>
          ))}
        </ul>
      )}
      {people.some((p) => p.owe !== 0) && (
        <p className="muted small">
          {people
            .filter((p) => p.owe > 0)
            .map((p) => (p.m.id === space.me ? t('You owe {amount} on cards', { amount: formatMoney(p.owe, currency) }) : t('{name} owes {amount} on cards', { name: p.m.displayName, amount: formatMoney(p.owe, currency) })))
            .join(' · ')}
        </p>
      )}
      <p className="muted small">{t('Accounts marked “Only me” aren’t counted for the other person.')}</p>
    </>
  )
  return props.onOpen ? (
    <button className="card hero money-totals tappable" onClick={props.onOpen}>
      {body}
    </button>
  ) : (
    <section className="card hero money-totals">{body}</section>
  )
}

function AccountSheet(props: { item: Item<AccountData> | null; space: Space; currency: string; used: string[]; onClose: () => void; onSaved: () => void; balance?: number }) {
  const { item } = props
  const d = item?.data
  const [name, setName] = useState(d?.name ?? '')
  const [type, setType] = useState(d?.type ?? 'Bank')
  const credit = type === 'Credit card'
  const startShown = d ? Math.abs(d.start) : 0
  const [start, setStart] = useState(d ? String(startShown / 100) : '')
  const [icon, setIcon] = useState(d?.icon ?? '')
  const [only, setOnly] = useState(item?.visibility === 'private')
  const { busy, error, run, setError } = useSubmit()
  const hasPartner = props.space.members.length > 1

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError(t('Give it a name.'))
      return
    }
    const cents = start.trim() === '' || Number(start) === 0 ? 0 : parseAmount(start)
    if (cents === null) {
      setError(t('Enter an amount of zero or more.'))
      return
    }
    const data: AccountData = { ...d, name: name.trim(), type: type.trim() || 'Other', start: credit ? -cents : cents, icon: icon.trim() || undefined }
    const visibility = only && hasPartner ? 'private' : 'shared'
    if (await run(() => (item ? api.updateItem(item.id, data, visibility) : api.addItem('account', data, visibility)))) {
      props.onSaved()
      props.onClose()
    }
  }

  return (
    <Sheet title={item ? t('Edit account') : t('Add an account')} onClose={props.onClose}>
      <form className="form" onSubmit={save}>
        <Field label={t('Name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder={t('e.g. Maybank, Touch ’n Go')} required autoFocus={!item} />
        <CategoryPicker label={t('Type')} placeholder={t('e.g. Gold, Crypto, Loan')} value={type} options={ACCOUNT_TYPES} used={props.used} onChange={setType} />
        <Field
          label={(credit ? (item ? t('Owing at the start ({currency})') : t('Owing now ({currency})')) : item ? t('Balance at the start ({currency})') : t('Balance now ({currency})')).replace('{currency}', props.currency)}
          hint={item ? t('To match the real balance today, use “Fix balance” instead.') : undefined}
          value={start}
          onChange={(e) => setStart(e.target.value)}
          inputMode="decimal"
          placeholder="0.00"
        />
        <Field label={t('Icon (optional)')} value={icon} onChange={(e) => setIcon(e.target.value)} maxLength={4} placeholder="🏦" />
        {hasPartner && (
          <label className="check">
            <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />
            🔒 {t('Only me')}
          </label>
        )}
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
      </form>
    </Sheet>
  )
}

function AccountDetail(props: AccountsProps & { account: Item<AccountData>; balance: number; onClose: () => void }) {
  const { account: a, currency, space } = props
  const mine = a.owner === space.me
  const [mode, setMode] = useState<null | 'edit' | 'fix' | 'move'>(null)
  const [shown, setShown] = useState(20)
  const { busy, error, run } = useSubmit()
  const nameOf = (id: string) => props.accounts.find((x) => x.id === id)?.data.name ?? t('another account')
  const list = movements(a.id, props.expenses, props.incomes, props.transfers, nameOf)

  async function archive() {
    if (await run(() => api.updateItem(a.id, { ...a.data, archived: !a.data.archived }))) {
      props.onChange()
      props.onClose()
    }
  }

  async function remove() {
    if (window.confirm(t('Delete this account? Spending and income stay, just without an account.')) && (await run(() => api.removeItem(a.id)))) {
      props.onChange()
      props.onClose()
    }
  }

  async function removeTransfer(id: string) {
    if (window.confirm(t('Delete this transfer?')) && (await run(() => api.removeItem(id)))) props.onChange()
  }

  return (
    <Sheet title={`${accountIcon(a.data)} ${a.data.name}`} onClose={props.onClose}>
      <div className="form">
        <div className="account-balance">
          <span className="muted small">{isCredit(a.data) && props.balance < 0 ? t('Owing') : t('Balance')}</span>
          <strong className={props.balance < 0 ? 'warn-text' : undefined}>{formatMoney(isCredit(a.data) ? Math.abs(props.balance) : props.balance, currency)}</strong>
          <span className="muted small">{t(a.data.type)}</span>
        </div>
        {mine && (
          <div className="row-buttons">
            <button className="button small" onClick={() => setMode('move')}>
              ⇄ {t('Transfer')}
            </button>
            <button className="button small" onClick={() => setMode('fix')}>
              ✏️ {t('Fix balance')}
            </button>
            <button className="button small" onClick={() => setMode('edit')}>
              {t('Edit')}
            </button>
          </div>
        )}
        <h3>{t('History')}</h3>
        {list.length === 0 ? (
          <p className="muted small">{t('Nothing yet. Pick this account when you add spending or income.')}</p>
        ) : (
          <ul className="list money-list">
            {list.slice(0, shown).map((m) => (
              <li key={m.id}>
                <div className="money-row">
                  <div>
                    <p>{m.what === 'fix' ? t('Balance fixed') : m.what === 'expense' || m.what === 'income' ? t(m.label) : m.label}</p>
                    <p className="muted small">
                      {formatDate(m.date)} · {t(m.what === 'expense' ? 'Spending' : m.what === 'income' ? 'Income' : m.what === 'fix' ? 'Correction' : 'Transfer')}
                    </p>
                  </div>
                  <span className={m.amount < 0 ? 'num' : 'num income-text'}>
                    {m.amount > 0 ? '+' : ''}
                    {formatMoney(m.amount, currency)}
                  </span>
                  {(m.what === 'transfer' || m.what === 'fix') && m.item.owner === space.me && (
                    <button className="icon-button" aria-label={t('Delete')} onClick={() => void removeTransfer(m.id)} disabled={busy}>
                      ×
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {list.length > shown && (
          <button className="button small" onClick={() => setShown((n) => n + 20)}>
            {t('Show more ({n} older)', { n: list.length - shown })}
          </button>
        )}
        {mine && (
          <>
            <button className="button" onClick={archive} disabled={busy}>
              {a.data.archived ? t('Show it again') : t('Hide (closed account)')}
            </button>
            <button className="button danger" onClick={remove} disabled={busy}>
              {t('Delete')}
            </button>
          </>
        )}
        {error && <p className="error">{error}</p>}
      </div>
      {mode === 'edit' && <AccountSheet item={a} space={space} currency={currency} used={props.accounts.map((x) => x.data.type)} onClose={() => setMode(null)} onSaved={props.onChange} />}
      {mode === 'fix' && <FixSheet account={a} balance={props.balance} currency={currency} onClose={() => setMode(null)} onSaved={props.onChange} />}
      {mode === 'move' && <TransferSheet {...props} from={a.id} onClose={() => setMode(null)} />}
    </Sheet>
  )
}

/** "The app says 120, the bank says 95": records the difference as a correction. */
function FixSheet(props: { account: Item<AccountData>; balance: number; currency: string; onClose: () => void; onSaved: () => void }) {
  const credit = isCredit(props.account.data)
  const [value, setValue] = useState(String(Math.abs(props.balance) / 100))
  const { busy, error, run, setError } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    const cents = Number(value) === 0 ? 0 : parseAmount(value)
    if (cents === null) {
      setError(t('Enter an amount of zero or more.'))
      return
    }
    const real = credit ? -cents : cents
    const diff = real - props.balance
    if (diff === 0) {
      props.onClose()
      return
    }
    const data: TransferData = { from: null, to: props.account.id, amount: diff, date: todayISO(), note: '' }
    if (await run(() => api.addItem('transfer', data))) {
      props.onSaved()
      props.onClose()
    }
  }

  return (
    <Sheet title={`✏️ ${t('Fix balance')}`} onClose={props.onClose}>
      <form className="form" onSubmit={save}>
        <Field
          label={(credit ? t('Owing now ({currency})') : t('Balance now ({currency})')).replace('{currency}', props.currency)}
          hint={t('Type what your bank or app shows now. The difference is saved as a correction.')}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          inputMode="decimal"
          autoFocus
        />
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
      </form>
    </Sheet>
  )
}

/** Move money: top up an e-wallet, pay off a card, give my partner cash. */
function TransferSheet(props: AccountsProps & { from: string | null; onClose: () => void }) {
  const { space, accounts } = props
  const mineList = pickable(accounts, space.me)
  const [from, setFrom] = useState(props.from ?? mineList[0]?.id ?? '')
  const others = accounts.filter((a) => !a.data.archived && a.id !== from)
  const [to, setTo] = useState(others[0]?.id ?? '')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(todayISO())
  const { busy, error, run, setError } = useSubmit()
  const label = (a: Item<AccountData>) => `${accountIcon(a.data)} ${a.data.name}${a.owner !== space.me ? ` · ${space.members.find((m) => m.id === a.owner)?.displayName ?? ''}` : ''}`

  async function save(e: FormEvent) {
    e.preventDefault()
    const cents = parseAmount(amount)
    if (!cents) {
      setError(t('Enter an amount above zero.'))
      return
    }
    if (!from || !to || from === to) {
      setError(t('Pick two different accounts.'))
      return
    }
    const data: TransferData = { from, to, amount: cents, date, note: note.trim() }
    if (await run(() => api.addItem('transfer', data))) {
      props.onChange()
      props.onClose()
    }
  }

  return (
    <Sheet title={`⇄ ${t('Transfer')}`} onClose={props.onClose}>
      <form className="form" onSubmit={save}>
        <label className="field">
          <span className="field-label">{t('From')}</span>
          <select value={from} onChange={(e) => setFrom(e.target.value)}>
            {mineList.map((a) => (
              <option key={a.id} value={a.id}>
                {label(a)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">{t('To')}</span>
          <select value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="" disabled>
              —
            </option>
            {others.map((a) => (
              <option key={a.id} value={a.id}>
                {label(a)}
              </option>
            ))}
          </select>
        </label>
        <Field label={t('Amount ({currency})', { currency: props.currency })} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="50.00" required autoFocus />
        <Field label={t('Note (optional)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder={t('Top up, pay off card…')} />
        <Field label={t('Date')} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
      </form>
    </Sheet>
  )
}

/** In the spending / income form: which account the money left or went into (optional). */
export function AccountPicker(props: { accounts: Item<AccountData>[]; owner: string; value: string | null; onChange: (id: string | null) => void; label: string }) {
  const list = pickable(props.accounts, props.owner, props.value)
  if (list.length === 0) return null
  return (
    <div className="field">
      <span className="field-label">{props.label}</span>
      <div className="chips">
        {list.map((a) => (
          <button type="button" key={a.id} className={a.id === props.value ? 'chip selected' : 'chip'} onClick={() => props.onChange(a.id)}>
            {accountIcon(a.data)} {a.data.name}
          </button>
        ))}
        <button type="button" className={!props.value ? 'chip selected' : 'chip'} onClick={() => props.onChange(null)}>
          {t('Not set')}
        </button>
      </div>
    </div>
  )
}
