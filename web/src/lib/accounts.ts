import type { ExpenseData, IncomeData } from './money'
import type { Item } from './types'

/** Account types offered first; people can type their own too. */
export const ACCOUNT_TYPES = ['Bank', 'Debit card', 'Credit card', 'E-wallet', 'Cash', 'Savings', 'Investment'] as const

const ICONS: Record<string, string> = {
  Bank: '🏦',
  'Debit card': '💳',
  'Credit card': '💳',
  'E-wallet': '📱',
  Cash: '💵',
  Savings: '🐷',
  Investment: '📈',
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
}

/**
 * Money moving between accounts (top up an e-wallet from the bank, pay off a card, give cash to my
 * partner). With no `from`, it's a correction: "the balance is actually …" (amount may be negative).
 */
export interface TransferData {
  from: string | null
  to: string
  /** Cents; above zero except for a correction. */
  amount: number
  date: string
  note: string
}

export type WithAccount<T> = T & { accountId?: string | null }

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
  for (const e of expenses) add(e.data.accountId, -e.data.amount)
  for (const i of incomes) add(i.data.accountId, i.data.amount)
  for (const tr of transfers) {
    add(tr.data.from, -tr.data.amount)
    add(tr.data.to, tr.data.amount)
  }
  return out
}

/** One person's money: what's in their accounts, what they owe on credit cards, and the two together. */
export function personTotals(accounts: Item<AccountData>[], bal: Map<string, number>, owner: string) {
  let have = 0
  let owe = 0
  for (const a of accounts) {
    if (a.owner !== owner) continue
    const b = bal.get(a.id) ?? 0
    if (isCredit(a.data)) owe -= b
    else have += b
  }
  return { have, owe, net: have - owe }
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
): Movement[] {
  const out: Movement[] = []
  for (const e of expenses) {
    if (e.data.accountId === accountId) out.push({ id: e.id, date: e.data.date, createdAt: e.createdAt, amount: -e.data.amount, label: e.data.note || e.data.category, what: 'expense', item: e })
  }
  for (const i of incomes) {
    if (i.data.accountId === accountId) out.push({ id: i.id, date: i.data.date, createdAt: i.createdAt, amount: i.data.amount, label: i.data.note || i.data.category, what: 'income', item: i })
  }
  for (const tr of transfers) {
    const d = tr.data
    if (d.to !== accountId && d.from !== accountId) continue
    if (!d.from) {
      out.push({ id: tr.id, date: d.date, createdAt: tr.createdAt, amount: d.amount, label: d.note, what: 'fix', item: tr })
    } else {
      const into = d.to === accountId
      out.push({ id: tr.id, date: d.date, createdAt: tr.createdAt, amount: into ? d.amount : -d.amount, label: d.note || (into ? `← ${nameOf(d.from)}` : `→ ${nameOf(d.to)}`), what: 'transfer', item: tr })
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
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
