import { useCallback, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import {
  ACCOUNT_TYPES,
  SET_ASIDE_TYPES,
  accountIcon,
  balances,
  epfParts,
  isCredit,
  isEpf,
  splitEpf,
  type EpfParts,
  movements,
  personTotals,
  pickable,
  type AccountData,
  type TransferData,
  type WithAccount,
} from '../../lib/accounts'
import { api } from '../../lib/api'
import { todayISO } from '../../lib/dates'
import { DayHead } from '../../components/DayHead'
import { dayGroups, dayTotals } from '../../lib/dayGroups'
import { t } from '../../lib/i18n'
import { CountUp } from '../../lib/motion'
import { hiddenMoney, useBalanceText, useBalancesShown } from '../../lib/hideMoney'
import { balance as debtBetween, formatMoney, parseAmount, SETTLE_UP, type ExpenseData, type IncomeData } from '../../lib/money'
import { Segmented } from '../../components/Segmented'
import type { Item, Space } from '../../lib/types'
import { CategoryPicker } from './CategoryPicker'
import { UnassignedCard } from './UnassignedCard'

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
  const bm = useBalanceText(currency)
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
      <UnassignedCard {...props} />
      <div className="row-buttons">
        <button className="button primary" onClick={() => setAdding(true)}>
          {t('+ Add an account')}
        </button>
        {live.some((a) => a.owner === space.me) && (live.length > 1 || space.members.length > 1) && (
          <button className="button" onClick={() => setMoving(true)}>
            ⇄ {t('Transfer')}
          </button>
        )}
      </div>
      {people.map((m) => {
        const mine = live.filter((a) => a.owner === m.id)
        const mineSelf = m.id === space.me
        return (
          <section className="card" key={m.id}>
            <div className="card-head">
              <h2>{mineSelf ? t('My accounts') : t('{name}’s accounts', { name: m.displayName })}</h2>
              {(mine.length > 0 || mineSelf) && <span className="num">{bm(personTotals(accounts, bal, m.id).net)}</span>}
            </div>
            {mine.length === 0 ? (
              <p className="muted small">
                {mineSelf
                  ? t('Add your bank, cards, e-wallets and cash to see how much you have.')
                  : t('{name} hasn’t shared any accounts yet. Accounts {name} adds show here, unless they’re marked “Only me”.', { name: m.displayName })}
              </p>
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
                            {a.data.excluded && <span className="tag">{t('Not counted')}</span>}
                          </p>
                          <p className="muted small">
                            {t(a.data.type)}
                            {isEpf(a.data) && ` · ${t('Flexible')} ${bm(epfParts(a, props.expenses, props.incomes, props.transfers).flexible)}`}
                          </p>
                        </div>
                        <span className={[b < 0 ? 'num warn-text' : 'num', a.data.excluded ? 'muted' : ''].join(' ')}>
                          {isCredit(a.data) && b < 0 ? t('owe {amount}', { amount: bm(-b) }) : bm(b)}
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
  const [on, flip] = useBalancesShown()
  const bm = useBalanceText(currency)
  if (accounts.length === 0) return null
  const bal = balances(accounts, props.expenses, props.incomes, props.transfers)
  const people = [...space.members].sort((a) => (a.id === space.me ? -1 : 1)).map((m) => ({ m, ...personTotals(accounts, bal, m.id) }))
  const total = people.reduce((s, p) => s + p.net, 0)
  const most = Math.max(1, ...people.map((p) => Math.abs(p.net)))
  const body = (
    <>
      <p className="hero-label">{people.length > 1 ? t('Our money') : t('My money')}</p>
      <p className="big-number money">
        {on ? <CountUp value={total} format={(n) => formatMoney(Math.round(n), currency)} /> : hiddenMoney(currency)}
      </p>
      {people.length > 1 && (
        <ul className="bars money-people">
          {people.map((p) => (
            <li key={p.m.id}>
              <span>{p.m.id === space.me ? t('Me') : p.m.displayName}</span>
              <span className="bar" aria-hidden>
                <span className={p.net < 0 ? 'over' : ''} style={{ width: on ? `${(Math.abs(p.net) / most) * 100}%` : '0%' }} />
              </span>
              <span className="num">{bm(p.net)}</span>
            </li>
          ))}
        </ul>
      )}
      {people.some((p) => p.owe !== 0) && (
        <p className="muted small">
          {people
            .filter((p) => p.owe > 0)
            .map((p) => (p.m.id === space.me ? t('You owe {amount} on cards', { amount: bm(p.owe) }) : t('{name} owes {amount} on cards', { name: p.m.displayName, amount: bm(p.owe) })))
            .join(' · ')}
        </p>
      )}
      {people.some((p) => p.aside !== 0) && (
        <p className="muted small">
          🏛️{' '}
          {people
            .filter((p) => p.aside !== 0)
            .map((p) => t('{name}: {amount} set aside', { name: p.m.id === space.me ? t('Me') : p.m.displayName, amount: bm(p.aside) }))
            .join(' · ')}{' '}
          ({t('not counted')})
        </p>
      )}
      <p className="muted small">{t('Accounts marked “Only me” aren’t counted for the other person.')}</p>
    </>
  )
  // The eye sits beside the card (not inside the tappable card), like a banking app's.
  const eye = (
    <button className="icon-button money-eye" onClick={flip} aria-pressed={on} aria-label={on ? t('Hide balances') : t('Show balances')}>
      {on ? '🙈' : '👁️'}
    </button>
  )
  return (
    <div className="money-totals-wrap">
      {props.onOpen ? (
        <button className="card hero money-totals tappable" onClick={props.onOpen}>
          {body}
        </button>
      ) : (
        <section className="card hero money-totals">{body}</section>
      )}
      {eye}
    </div>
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
  const [excluded, setExcluded] = useState(!!d?.excluded)
  const epf = isEpf({ type } as AccountData)
  const [parts, setParts] = useState(() => toText(d?.epf ?? (d && isEpf(d) ? splitEpf(d.start) : null)))
  const { busy, error, run, setError } = useSubmit()
  const hasPartner = props.space.members.length > 1
  function pickType(next: string) {
    // EPF and the like: money you can't use now, so leave it out of the total (can be changed).
    if (SET_ASIDE_TYPES.includes(next) !== SET_ASIDE_TYPES.includes(type)) setExcluded(SET_ASIDE_TYPES.includes(next))
    setType(next)
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError(t('Give it a name.'))
      return
    }
    const epfStart = epf ? fromText(parts) : null
    const cents = epf ? (epfStart ? epfStart.retirement + epfStart.sejahtera + epfStart.flexible : null) : start.trim() === '' || Number(start) === 0 ? 0 : parseAmount(start)
    if (cents === null) {
      setError(t('Enter an amount of zero or more.'))
      return
    }
    const data: AccountData = { ...d, name: name.trim(), type: type.trim() || 'Other', start: credit ? -cents : cents, icon: icon.trim() || undefined, excluded, epf: epfStart ?? undefined }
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
        <CategoryPicker label={t('Type')} placeholder={t('e.g. Gold, Crypto, Loan')} value={type} options={ACCOUNT_TYPES} used={props.used} onChange={pickType} />
        {epf ? (
          <EpfFields
            parts={parts}
            onChange={setParts}
            currency={props.currency}
            title={item ? t('At the start') : t('Now (from the KWSP app)')}
            hint={item ? t('To match the real balance today, use “Fix balance” instead.') : t('New money into it is split 75% Retirement, 15% Sejahtera, 10% Flexible. Only Flexible can be taken out any time.')}
          />
        ) : (
          <Field
            label={(credit ? (item ? t('Owing at the start ({currency})') : t('Owing now ({currency})')) : item ? t('Balance at the start ({currency})') : t('Balance now ({currency})')).replace('{currency}', props.currency)}
            hint={item ? t('To match the real balance today, use “Fix balance” instead.') : undefined}
            value={start}
            onChange={(e) => setStart(e.target.value)}
            inputMode="decimal"
            placeholder="0.00"
          />
        )}
        <Field label={t('Icon (optional)')} value={icon} onChange={(e) => setIcon(e.target.value)} maxLength={4} placeholder="🏦" />
        <label className="check">
          <input type="checkbox" checked={excluded} onChange={(e) => setExcluded(e.target.checked)} />
          🏛️ {t('Don’t count it in the total')}
        </label>
        <p className="field-hint">{t('For money you can’t use now, like EPF or a fixed deposit. Its balance is still shown.')}</p>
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
  const [on, flip] = useBalancesShown()
  const mine = a.owner === space.me
  const [mode, setMode] = useState<null | 'edit' | 'fix' | 'move'>(null)
  const [shown, setShown] = useState(20)
  const { busy, error, run } = useSubmit()
  const nameOf = (id: string) => props.accounts.find((x) => x.id === id)?.data.name ?? t('another account')
  const personOf = (id: string) => (id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? ''))
  const list = movements(a.id, props.expenses, props.incomes, props.transfers, nameOf, personOf)
  const totals = dayTotals(list, (m) => m.date, (m) => m.amount)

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
          <button type="button" className="balance-reveal" onClick={flip} aria-label={on ? t('Hide balances') : t('Show balances')}>
            <strong className={on && props.balance < 0 ? 'warn-text' : undefined}>{on ? formatMoney(isCredit(a.data) ? Math.abs(props.balance) : props.balance, currency) : hiddenMoney(currency)}</strong>
            <span aria-hidden>{on ? '🙈' : '👁️'}</span>
          </button>
          <span className="muted small">{t(a.data.type)}</span>
        </div>
        {isEpf(a.data) && <EpfBreakdown parts={epfParts(a, props.expenses, props.incomes, props.transfers)} currency={currency} />}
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
          <p className="muted small">{mine ? t('Nothing yet. Pick this account when you add spending or income.') : t('Nothing yet. What {name} adds to this account shows here.', { name: personOf(a.owner) })}</p>
        ) : (
          dayGroups(list.slice(0, shown), (m) => m.date).map((day) => {
            const net = totals.get(day.date) ?? 0
            return (
          <div key={day.date} className="day-group">
            <DayHead date={day.date} total={`${net > 0 ? '+' : ''}${formatMoney(net, currency)}`} className={net > 0 ? 'income-text' : undefined} />
          <ul className="list money-list">
            {day.items.map((m) => (
              <li key={m.id}>
                <div className="money-row">
                  <div>
                    <p>{m.what === 'fix' ? t('Balance fixed') : m.what === 'expense' || m.what === 'income' ? t(m.label) : m.label}</p>
                    <p className="muted small">
                      {t(m.what === 'expense' ? 'Spending' : m.what === 'income' ? 'Income' : m.what === 'fix' ? 'Correction' : 'Transfer')}
                    </p>
                  </div>
                  <span className={m.amount < 0 ? 'num' : 'num income-text'}>
                    {m.amount > 0 ? '+' : ''}
                    {formatMoney(m.amount, currency)}
                  </span>
                  {m.item.kind === 'transfer' && m.item.owner === space.me && (
                    <button className="icon-button" aria-label={t('Delete')} onClick={() => void removeTransfer(m.item.id)} disabled={busy}>
                      ×
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          </div>
            )
          })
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
      {mode === 'fix' && <FixSheet account={a} balance={props.balance} parts={isEpf(a.data) ? epfParts(a, props.expenses, props.incomes, props.transfers) : null} currency={currency} onClose={() => setMode(null)} onSaved={props.onChange} />}
      {mode === 'move' && <TransferSheet {...props} from={a.id} onClose={() => setMode(null)} />}
    </Sheet>
  )
}

/** "The app says 120, the bank says 95": records the difference as a correction. */
function FixSheet(props: { account: Item<AccountData>; balance: number; parts: EpfParts | null; currency: string; onClose: () => void; onSaved: () => void }) {
  const credit = isCredit(props.account.data)
  const [value, setValue] = useState(String(Math.abs(props.balance) / 100))
  const [parts, setParts] = useState(() => toText(props.parts))
  const { busy, error, run, setError } = useSubmit()

  async function save(e: FormEvent) {
    e.preventDefault()
    if (props.parts) {
      // EPF: each of the three to what the KWSP app shows.
      const real = fromText(parts)
      if (!real) {
        setError(t('Enter an amount of zero or more.'))
        return
      }
      const change: EpfParts = { retirement: real.retirement - props.parts.retirement, sejahtera: real.sejahtera - props.parts.sejahtera, flexible: real.flexible - props.parts.flexible }
      const diff = change.retirement + change.sejahtera + change.flexible
      if (!change.retirement && !change.sejahtera && !change.flexible) {
        props.onClose()
        return
      }
      const data: TransferData = { from: null, to: props.account.id, amount: diff, date: todayISO(), note: '', parts: change }
      if (await run(() => api.addItem('transfer', data))) {
        props.onSaved()
        props.onClose()
      }
      return
    }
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
        {props.parts ? (
          <EpfFields parts={parts} onChange={setParts} currency={props.currency} title={t('Now (from the KWSP app)')} hint={t('Type what your bank or app shows now. The difference is saved as a correction.')} />
        ) : (
          <Field
            label={(credit ? t('Owing now ({currency})') : t('Balance now ({currency})')).replace('{currency}', props.currency)}
            hint={t('Type what your bank or app shows now. The difference is saved as a correction.')}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            inputMode="decimal"
            autoFocus
          />
        )}
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
      </form>
    </Sheet>
  )
}

/**
 * Move money: between my own accounts (top up an e-wallet, pay off a card), to my partner, or got from
 * my partner (they gave me cash or sent it to my bank). Money between us can count as paying back what
 * one of us owes (a settle-up), so the debt goes down too.
 */
export function TransferSheet(props: AccountsProps & { from: string | null; toPartner?: boolean; fromPartner?: boolean; amount?: number; onClose: () => void }) {
  const { space, accounts } = props
  const partner = space.members.find((m) => m.id !== space.me) ?? null
  const mineList = pickable(accounts, space.me)
  const theirList = partner ? pickable(accounts, partner.id) : []
  const [mode, setMode] = useState<'mine' | 'partner' | 'fromPartner'>(partner && props.fromPartner ? 'fromPartner' : partner && props.toPartner ? 'partner' : 'mine')
  const got = mode === 'fromPartner' && !!partner
  const [fromMine, setFrom] = useState(props.from ?? mineList[0]?.id ?? '')
  // From my partner: out of one of their accounts (optional: cash, or one I can't see), into one of mine.
  const [fromTheirs, setFromTheirs] = useState('')
  const from = got ? (theirList.some((a) => a.id === fromTheirs) ? fromTheirs : '') : fromMine
  const targets = got ? mineList : mode === 'partner' && partner ? theirList : mineList.filter((a) => a.id !== from)
  const [to, setTo] = useState('')
  const toId = targets.some((a) => a.id === to) ? to : mode === 'partner' ? '' : (targets[0]?.id ?? '')
  const [amount, setAmount] = useState(props.amount ? String(props.amount / 100) : '')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(todayISO())
  // What one of us owes the other now (from shared spending): money between us can pay it back.
  const owed = partner ? debtBetween(props.expenses, space.me, partner.id) : 0
  const iOwe = Math.max(0, -owed)
  const theyOwe = Math.max(0, owed)
  const owing = got ? theyOwe : mode === 'partner' ? iOwe : 0
  const [settle, setSettle] = useState(true)
  const { busy, error, run, setError } = useSubmit()
  const label = (a: Item<AccountData>) => `${accountIcon(a.data)} ${a.data.name}`

  async function save(e: FormEvent) {
    e.preventDefault()
    const cents = parseAmount(amount)
    if (!cents) {
      setError(t('Enter an amount above zero.'))
      return
    }
    if (got ? !toId : !from || (mode === 'mine' && (!toId || toId === from))) {
      setError(got ? t('Pick the account it went into.') : t('Pick two different accounts.'))
      return
    }
    const fromAccount = accounts.find((a) => a.id === from)
    if (fromAccount && isEpf(fromAccount.data)) {
      const free = epfParts(fromAccount, props.expenses, props.incomes, props.transfers).flexible
      if (cents > free) {
        setError(t('From EPF you can only take out what’s in Flexible: {amount}.', { amount: formatMoney(Math.max(0, free), props.currency) }))
        return
      }
    }
    let ok: boolean
    if (got && settle && theyOwe > 0) {
      // They paid me back: a settle-up "paid by them, for me" (lowers what they owe) into my account.
      const data: WithAccount<ExpenseData> = { amount: cents, note: note.trim() || t('Settle up'), category: SETTLE_UP, paidBy: partner!.id, split: 'other', date, accountId: from || null, toAccountId: toId, fromMember: partner!.id }
      ok = await run(() => api.addItem('expense', data))
    } else if (mode === 'partner' && partner && settle && iOwe > 0) {
      // Paying back: a settle-up (lowers the debt) that also moves the money between our accounts.
      const data: WithAccount<ExpenseData> = { amount: cents, note: note.trim() || t('Settle up'), category: SETTLE_UP, paidBy: space.me, split: 'other', date, accountId: from, toAccountId: toId || null, toMember: partner.id }
      ok = await run(() => api.addItem('expense', data))
    } else {
      const data: TransferData = { from: from || null, to: toId || null, amount: cents, date, note: note.trim(), ...(got ? { fromMember: partner!.id } : mode === 'partner' && partner ? { toMember: partner.id } : {}) }
      ok = await run(() => api.addItem('transfer', data))
    }
    if (ok) {
      props.onChange()
      props.onClose()
    }
  }

  return (
    <Sheet title={`⇄ ${t('Transfer')}`} onClose={props.onClose}>
      <form className="form" onSubmit={save}>
        {partner && (
          <Segmented
            label={t('Transfer')}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'mine', label: t('My accounts') },
              { value: 'partner', label: t('To {name}', { name: partner.displayName }) },
              { value: 'fromPartner', label: t('From {name}', { name: partner.displayName }) },
            ]}
          />
        )}
        <label className="field">
          <span className="field-label">{got ? t('Out of {name}’s account', { name: partner!.displayName }) : t('From')}</span>
          {got ? (
            <select value={from} onChange={(e) => setFromTheirs(e.target.value)}>
              <option value="">{t('Not set (cash…)')}</option>
              {theirList.map((a) => (
                <option key={a.id} value={a.id}>
                  {label(a)}
                </option>
              ))}
            </select>
          ) : (
            <select value={from} onChange={(e) => setFrom(e.target.value)}>
              {mineList.map((a) => (
                <option key={a.id} value={a.id}>
                  {label(a)}
                </option>
              ))}
            </select>
          )}
        </label>
        <label className="field">
          <span className="field-label">{got ? t('Into my account') : mode === 'partner' && partner ? t('Into {name}’s account', { name: partner.displayName }) : t('To')}</span>
          <select value={toId} onChange={(e) => setTo(e.target.value)}>
            {mode === 'partner' ? <option value="">{t('Not set')}</option> : !targets.length && <option value="">—</option>}
            {targets.map((a) => (
              <option key={a.id} value={a.id}>
                {label(a)}
              </option>
            ))}
          </select>
        </label>
        <Field label={t('Amount ({currency})', { currency: props.currency })} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="50.00" required autoFocus={!props.amount} />
        {partner && owing > 0 && (
          <label className="check">
            <input type="checkbox" checked={settle} onChange={(e) => setSettle(e.target.checked)} />
            🤝 {got ? t('It pays back what {name} owes me ({amount})', { name: partner.displayName, amount: formatMoney(owing, props.currency) }) : t('It pays back what I owe {name} ({amount})', { name: partner.displayName, amount: formatMoney(owing, props.currency) })}
          </label>
        )}
        {partner && mode !== 'mine' && <p className="field-hint">{t('{name} gets a notification, and sees it in their account.', { name: partner.displayName })}</p>}
        <Field label={t('Note (optional)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder={mode !== 'mine' ? t('Dinner money, rent…') : t('Top up, pay off card…')} />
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
export function AccountPicker(props: { accounts: Item<AccountData>[]; owner: string; value: string | null; onChange: (id: string | null) => void; label: string; spending?: boolean }) {
  // Nothing is paid straight from EPF: take it out of Flexible with a transfer first.
  const list = pickable(props.accounts, props.owner, props.value).filter((a) => !props.spending || !isEpf(a.data) || a.id === props.value)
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

type PartsText = Record<keyof EpfParts, string>
const EPF_KEYS: { key: keyof EpfParts; label: string; emoji: string }[] = [
  { key: 'retirement', label: 'Retirement (Persaraan)', emoji: '🔒' },
  { key: 'sejahtera', label: 'Sejahtera', emoji: '🏠' },
  { key: 'flexible', label: 'Flexible (Fleksibel)', emoji: '💸' },
]

function toText(p: EpfParts | null | undefined): PartsText {
  const f = (c: number | undefined) => (c ? String(c / 100) : '')
  return { retirement: f(p?.retirement), sejahtera: f(p?.sejahtera), flexible: f(p?.flexible) }
}

function fromText(p: PartsText): EpfParts | null {
  const out = { retirement: 0, sejahtera: 0, flexible: 0 }
  for (const k of Object.keys(out) as (keyof EpfParts)[]) {
    const v = p[k].trim()
    if (v === '' || Number(v) === 0) continue
    const c = parseAmount(v)
    if (c === null) return null
    out[k] = c
  }
  return out
}

/** The three EPF amounts, typed in. */
function EpfFields(props: { parts: PartsText; onChange: (p: PartsText) => void; currency: string; title: string; hint: string }) {
  return (
    <fieldset className="epf-fields">
      <legend>{props.title}</legend>
      {EPF_KEYS.map((k) => (
        <Field
          key={k.key}
          label={`${k.emoji} ${t(k.label)} (${props.currency})`}
          value={props.parts[k.key]}
          onChange={(e) => props.onChange({ ...props.parts, [k.key]: e.target.value })}
          inputMode="decimal"
          placeholder="0.00"
        />
      ))}
      <p className="field-hint">{props.hint}</p>
    </fieldset>
  )
}

/** EPF's three accounts, with what each is for. */
function EpfBreakdown({ parts, currency }: { parts: EpfParts; currency: string }) {
  const bm = useBalanceText(currency)
  const total = Math.max(1, parts.retirement + parts.sejahtera + parts.flexible)
  const notes: Record<keyof EpfParts, string> = {
    retirement: 'Locked until you retire (55)',
    sejahtera: 'Only for housing, education, health…',
    flexible: 'Can be taken out any time',
  }
  return (
    <ul className="bars epf-parts">
      {EPF_KEYS.map((k) => (
        <li key={k.key}>
          <span>
            {k.emoji} {t(k.label)}
            <span className="muted small">{t(notes[k.key])}</span>
          </span>
          <span className="bar" aria-hidden>
            <span style={{ width: `${(Math.max(0, parts[k.key]) / total) * 100}%` }} />
          </span>
          <span className="num">{bm(parts[k.key])}</span>
        </li>
      ))}
    </ul>
  )
}
