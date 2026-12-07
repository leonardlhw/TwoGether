import type { ExpenseData, IncomeData } from './money'
import type { Item } from './types'

/** Account types offered first; people can type their own too. */
export const ACCOUNT_TYPES = ['Bank', 'Debit card', 'Credit card', 'E-wallet', 'Cash', 'Savings', 'Investment', 'EPF'] as const

/** Types that usually aren't money you can use now, so they start out not counted in the total. */
export const SET_ASIDE_TYPES = ['EPF']

const ICONS: Record<string, string> = {
  Bank: '🏦',
  'Debit card': '💳',
  'Credit card': '💳',
  'E-wallet': '📱',
  Cash: '💵',
  Savings: '🐷',
  Investment: '📈',
  EPF: '🏛️',
}

/** One place money sits: a bank account, a card, an e-wallet, cash… Whose it is = the item's owner. */
export interface AccountData {
  name: string
  /** One of ACCOUNT_TYPES or the person's own. */
  type: string
  /** What was in it when it was added (cents; a credit card owing money is negative). */
  start: number
  /** Optional own emoji instead of the type's. */
  icon?: string
  /** Hidden from the lists, kept for history. */
  archived?: boolean
  /** Not counted in my / our total (EPF, money locked away…); still shown with its own balance. */
  excluded?: boolean
  /** EPF only: what was in each of its three accounts when added (cents). `start` is their sum. */
  epf?: EpfParts
}

/**
 * Money moving between accounts (top up an e-wallet from the bank, pay off a card, give cash to my
 * partner). With no `from`, it's a correction: "the balance is actually …" (amount may be negative).
 */
export interface TransferData {
  from: string | null
  /** The account it went into; null when sent to my partner without picking their account. */
  to: string | null
  /** Sent to my partner: who (so they're told, and it shows for them without an account). */
  toMember?: string
  /** Got from my partner (recorded by me): who sent it. `from` is their account, or null if not picked. */
  fromMember?: string
  /** Cents; above zero except for a correction. */
  amount: number
  date: string
  note: string
  /** EPF balance fix: the change in each of its three accounts (adds up to `amount`). */
  parts?: EpfParts
}

/** A spending / income record tied to an account. A settle-up may also name the account it was paid into. */
export type WithAccount<T> = T & { accountId?: string | null; toAccountId?: string | null; toMember?: string; fromMember?: string }

export function accountIcon(a: AccountData): string {
  return a.icon || ICONS[a.type] || '👛'
}

/** A credit card's balance is what's owed: shown as a debt, not money we have. */
export const isCredit = (a: AccountData) => a.type === 'Credit card'

/** Each account's balance now: start + income in − spending out ± transfers. */
export function balances(
  accounts: Item<AccountData>[],
  expenses: Item<WithAccount<ExpenseData>>[],
  incomes: Item<WithAccount<IncomeData>>[],
  transfers: Item<TransferData>[],
): Map<string, number> {
  const out = new Map<string, number>()
  for (const a of accounts) out.set(a.id, a.data.start ?? 0)
  const add = (id: string | null | undefined, cents: number) => {
    if (id && out.has(id)) out.set(id, out.get(id)! + cents)
  }
  for (const e of expenses) {
    add(e.data.accountId, -e.data.amount)
    add(e.data.toAccountId, e.data.amount) // paid back into my partner's account
  }
  for (const i of incomes) add(i.data.accountId, i.data.amount)
  for (const tr of transfers) {
    add(tr.data.from, -tr.data.amount)
    add(tr.data.to, tr.data.amount)
  }
  return out
}

/**
 * One person's money: what's in their accounts, what they owe on credit cards, and the two together.
 * Accounts set aside (EPF…) aren't in any of these; `aside` is their total, shown on its own.
 */
export function personTotals(accounts: Item<AccountData>[], bal: Map<string, number>, owner: string) {
  let have = 0
  let owe = 0
  let aside = 0
  for (const a of accounts) {
    if (a.owner !== owner) continue
    const b = bal.get(a.id) ?? 0
    if (a.data.excluded) aside += b
    else if (isCredit(a.data)) owe -= b
    else have += b
  }
  return { have, owe, net: have - owe, aside }
}

export interface Movement {
  id: string
  date: string
  createdAt: string
  /** + into the account, − out of it. */
  amount: number
  label: string
  what: 'expense' | 'income' | 'transfer' | 'fix'
  item: Item<unknown>
}

/** Everything that changed one account's balance, newest first. */
export function movements(
  accountId: string,
  expenses: Item<WithAccount<ExpenseData>>[],
  incomes: Item<WithAccount<IncomeData>>[],
  transfers: Item<TransferData>[],
  nameOf: (accountId: string) => string,
  personOf: (member: string) => string = () => '',
): Movement[] {
  const out: Movement[] = []
  for (const e of expenses) {
    if (e.data.accountId === accountId) out.push({ id: e.id, date: e.data.date, createdAt: e.createdAt, amount: -e.data.amount, label: e.data.note || e.data.category, what: 'expense', item: e })
    if (e.data.toAccountId === accountId) out.push({ id: `${e.id}-in`, date: e.data.date, createdAt: e.createdAt, amount: e.data.amount, label: `← ${personOf(e.data.fromMember ?? e.owner)}`, what: 'transfer', item: e })
  }
  for (const i of incomes) {
    if (i.data.accountId === accountId) out.push({ id: i.id, date: i.data.date, createdAt: i.createdAt, amount: i.data.amount, label: i.data.note || i.data.category, what: 'income', item: i })
  }
  for (const tr of transfers) {
    const d = tr.data
    if (d.to !== accountId && d.from !== accountId) continue
    if (!d.from && d.to && !d.fromMember) {
      out.push({ id: tr.id, date: d.date, createdAt: tr.createdAt, amount: d.amount, label: d.note, what: 'fix', item: tr })
    } else {
      const into = d.to === accountId
      out.push({ id: tr.id, date: d.date, createdAt: tr.createdAt, amount: into ? d.amount : -d.amount, label: transferLabel(d, into, tr.owner, nameOf, personOf), what: 'transfer', item: tr })
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
}

/** "→ Touch n Go", "→ Sam", "← Sam · Top up"… */
function transferLabel(d: TransferData, into: boolean, by: string, nameOf: (id: string) => string, personOf: (m: string) => string): string {
  const other = d.toMember ? (into ? personOf(by) : personOf(d.toMember)) : d.fromMember ? (into ? personOf(d.fromMember) : personOf(by)) : into ? nameOf(d.from!) : nameOf(d.to!)
  const arrow = `${into ? '←' : '→'} ${other}`
  return d.note ? `${arrow} · ${d.note}` : arrow
}

/** Accounts someone can pick, theirs first by most used, without archived ones (unless already picked). */
export function pickable(accounts: Item<AccountData>[], owner: string, keep?: string | null): Item<AccountData>[] {
  return accounts.filter((a) => a.owner === owner && (!a.data.archived || a.id === keep))
}

const LAST_KEY = 'twogether.lastAccount.'

/** The account last used for spending / income on this phone, to pick it again. */
export function lastAccount(kind: 'expense' | 'income'): string | null {
  try {
    return localStorage.getItem(LAST_KEY + kind)
  } catch {
    return null
  }
}

export function rememberAccount(kind: 'expense' | 'income', id: string | null | undefined) {
  try {
    if (id) localStorage.setItem(LAST_KEY + kind, id)
  } catch {
    // private mode: just don't remember
  }
}

/** EPF (KWSP): its three accounts. */
export interface EpfParts {
  /** Akaun Persaraan: locked until retirement. */
  retirement: number
  /** Akaun Sejahtera: housing, education, health… */
  sejahtera: number
  /** Akaun Fleksibel: can be taken out any time. */
  flexible: number
}

export const isEpf = (a: AccountData) => a.type === 'EPF'

/** New money into EPF is split 75% / 15% / 10% (KWSP, since May 2024). */
export function splitEpf(cents: number): EpfParts {
  const retirement = Math.round(cents * 0.75)
  const sejahtera = Math.round(cents * 0.15)
  return { retirement, sejahtera, flexible: cents - retirement - sejahtera }
}

/**
 * An EPF account's three balances now: its start, each payment in split 75/15/10, and anything
 * taken out from Flexible (the only one you can withdraw from freely).
 */
export function epfParts(
  account: Item<AccountData>,
  expenses: Item<WithAccount<ExpenseData>>[],
  incomes: Item<WithAccount<IncomeData>>[],
  transfers: Item<TransferData>[],
): EpfParts {
  const p: EpfParts = account.data.epf ? { ...account.data.epf } : splitEpf(account.data.start ?? 0)
  const add = (x: EpfParts) => {
    p.retirement += x.retirement
    p.sejahtera += x.sejahtera
    p.flexible += x.flexible
  }
  const id = account.id
  for (const i of incomes) if (i.data.accountId === id) add(splitEpf(i.data.amount))
  for (const e of expenses) {
    if (e.data.toAccountId === id) add(splitEpf(e.data.amount))
    if (e.data.accountId === id) p.flexible -= e.data.amount
  }
  for (const tr of transfers) {
    const d = tr.data
    if (d.to === id && !d.from && !d.fromMember) add(d.parts ?? (d.amount >= 0 ? splitEpf(d.amount) : { retirement: 0, sejahtera: 0, flexible: d.amount }))
    else if (d.to === id) add(splitEpf(d.amount))
    if (d.from === id) p.flexible -= d.amount
  }
  return p
}

/**
 * Whose account a record's money moves in: income is the owner's; shared spending is whoever paid,
 * "just mine" spending is the owner's (the same person the add/edit sheet offers accounts for).
 */
export function accountOwnerOf(item: Item<WithAccount<ExpenseData>> | Item<WithAccount<IncomeData>>): string {
  const d = item.data as Partial<ExpenseData>
  if (d.split === undefined) return item.owner
  return d.split === 'personal' ? item.owner : (d.paidBy ?? item.owner)
}

/** Records of `person` in `month` (YYYY-MM) that aren't in any account, though they have accounts. */
export function unassigned<T extends WithAccount<ExpenseData> | WithAccount<IncomeData>>(
  list: Item<T>[],
  accounts: Item<AccountData>[],
  person: string,
  month: string,
): Item<T>[] {
  if (!accounts.some((a) => a.owner === person && !a.data.archived)) return []
  return list.filter((r) => !r.data.accountId && r.data.date.startsWith(month) && accountOwnerOf(r) === person)
}
