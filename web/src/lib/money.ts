import type { Item } from './types'

/** How an expense is shared: half each, all for the other person, or only my own. */
export type Split = 'equal' | 'other' | 'personal'

export const CATEGORIES = ['Food', 'Dates', 'Groceries', 'Home', 'Transport', 'Gifts', 'Other'] as const
export const SETTLE_UP = 'Settle up'

export interface ExpenseData {
  /** In cents, to avoid rounding errors. */
  amount: number
  note: string
  category: string
  paidBy: string
  split: Split
  date: string
  /** A photo of the receipt, if we kept one. */
  receiptId?: string | null
  /** Paid in another currency on a trip: the amount there (cents) and its code. `amount` is in ours. */
  local?: { amount: number; currency: string } | null
}

export interface BudgetData {
  /** Monthly budget for shared spending, in cents. 0 means no budget. */
  monthly: number
  currency: string
  /** How much we want to save together each month, in cents (income minus spending). 0 or missing: not set. */
  savingsGoal?: number
}

export const DEFAULT_BUDGET: BudgetData = { monthly: 0, currency: 'RM' }

/** How much of an expense the person who did not pay owes the payer. */
export function owedShare(e: ExpenseData): number {
  return e.split === 'equal' ? e.amount / 2 : e.split === 'other' ? e.amount : 0
}

/**
 * What the partner owes me, in cents (negative: I owe them).
 * A "settle up" is recorded as a payment for the other person, so it cancels the debt.
 */
export function balance(expenses: Item<ExpenseData>[], me: string, partner: string): number {
  let total = 0
  for (const { data } of expenses) {
    if (data.paidBy === me) total += owedShare(data)
    else if (data.paidBy === partner) total -= owedShare(data)
  }
  return Math.round(total)
}

/** Shared spending (not personal, not settle-ups) in the month of `monthISO` ('YYYY-MM'), by category. */
export function monthSpending(expenses: Item<ExpenseData>[], monthISO: string) {
  const byCategory = new Map<string, number>()
  let total = 0
  for (const { data } of expenses) {
    if (data.split === 'personal' || data.category === SETTLE_UP || !data.date.startsWith(monthISO)) continue
    total += data.amount
    byCategory.set(data.category, (byCategory.get(data.category) ?? 0) + data.amount)
  }
  const categories = [...byCategory.entries()].sort((a, b) => b[1] - a[1])
  return { total, categories }
}

export function formatMoney(cents: number, currency: string): string {
  const abs = Math.abs(cents) / 100
  const text = abs.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${cents < 0 ? '−' : ''}${currency} ${text}`
}

/** "12.5" or "12,50" → 1250 cents; null if not a positive amount. */
export function parseAmount(text: string): number | null {
  const n = Number(text.replace(',', '.').replace(/[^\d.]/g, ''))
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null
}

export const INCOME_CATEGORIES = ['Salary', 'Part-time', 'Allowance', 'Bonus', 'Gift', 'Other'] as const

export interface IncomeData {
  /** In cents. Whose income it is = the item's owner. */
  amount: number
  note: string
  category: string
  date: string
}

/** 'YYYY-MM' for the `n` months ending with the month of `today`, oldest first. */
export function lastMonths(today: string, n: number): string[] {
  const [y, m] = today.split('-').map(Number)
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1))
    return d.toISOString().slice(0, 7)
  })
}

/** 'YYYY-MM' moved by `delta` months. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7)
}

/** Money that actually left someone's pocket: every expense except settle-ups. */
function isSpending(e: ExpenseData): boolean {
  return e.category !== SETTLE_UP
}

/** One person's income and spending (what they paid) in a month. */
export function personMonth(expenses: Item<ExpenseData>[], incomes: Item<IncomeData>[], person: string, month: string) {
  const income = incomes
    .filter((i) => i.owner === person && i.data.date.startsWith(month))
    .reduce((sum, i) => sum + i.data.amount, 0)
  const spent = expenses
    .filter((e) => e.data.paidBy === person && isSpending(e.data) && e.data.date.startsWith(month))
    .reduce((sum, e) => sum + e.data.amount, 0)
  return { income, spent }
}

/** Income and spending of both of us together, for each month in `months`. */
export function monthlyTotals(expenses: Item<ExpenseData>[], incomes: Item<IncomeData>[], months: string[]) {
  return months.map((month) => ({
    month,
    income: incomes.filter((i) => i.data.date.startsWith(month)).reduce((s, i) => s + i.data.amount, 0),
    spent: expenses
      .filter((e) => isSpending(e.data) && e.data.date.startsWith(month))
      .reduce((s, e) => s + e.data.amount, 0),
  }))
}

export interface SavingsMonth {
  month: string
  income: number
  spent: number
  /** Income minus spending (can be negative). */
  saved: number
  /** 'hit' / 'missed' for finished months, 'progress' for this month, 'empty' when nothing was logged. */
  status: 'hit' | 'missed' | 'progress' | 'empty'
}

/**
 * Our savings goal, month by month: everything both of us earned minus everything spent
 * (settle-ups don't count; they only move money between us). The current month is in progress.
 */
export function savingsHistory(expenses: Item<ExpenseData>[], incomes: Item<IncomeData>[], goal: number, thisMonth: string, count = 6): SavingsMonth[] {
  return monthlyTotals(expenses, incomes, lastMonths(`${thisMonth}-01`, count)).map(({ month, income, spent }) => {
    const saved = income - spent
    const status: SavingsMonth['status'] =
      month === thisMonth ? (goal > 0 && saved >= goal ? 'hit' : 'progress') : income === 0 && spent === 0 ? 'empty' : saved >= goal ? 'hit' : 'missed'
    return { month, income, spent, saved, status }
  })
}

/** Months in a row we hit the goal, counting back from this month (or last month if this one isn't hit yet). */
export function savingsStreak(history: SavingsMonth[]): number {
  let n = 0
  for (let i = history.length - 1; i >= 0; i--) {
    const s = history[i].status
    if (s === 'hit') n++
    else if (s === 'progress' && i === history.length - 1) continue
    else break
  }
  return n
}

/**
 * A recurring record (a "bill"): the server adds it to spending, or to income, on its days.
 * Monthly on `day` (from `from`, 'YYYY-MM'), or weekly on `weekdays` (from `start`, 'YYYY-MM-DD').
 * Older bills have neither `type` nor `repeat`: they are monthly spending.
 */
export interface BillData {
  name: string
  /** Cents. */
  amount: number
  category: string
  /** Spending (default) or income. */
  type?: 'expense' | 'income'
  repeat?: 'monthly' | 'weekly'
  /** Day of the month, 1 to 31 (short months use their last day). */
  day: number
  /** Weekly: days of the week (0 = Sunday … 6 = Saturday). */
  weekdays?: number[]
  /** Weekly: the first date it may be added. */
  start?: string
  split: Split
  paidBy: string
  active: boolean
  from: string
}

export const billType = (b: BillData) => b.type ?? 'expense'
export const billRepeat = (b: BillData) => b.repeat ?? 'monthly'

/** The next date (today or later) a monthly bill is added, as 'YYYY-MM-DD'. */
export function nextBillDate(day: number, from: string, today: string): string {
  let [y, m] = today.split('-').map(Number)
  const [fy, fm] = (from || today.slice(0, 7)).split('-').map(Number)
  if (y * 12 + m < fy * 12 + fm) [y, m] = [fy, fm]
  for (let i = 0; i < 3; i++) {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
    const date = `${y}-${String(m).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`
    if (date >= today) return date
    m += 1
    if (m > 12) [y, m] = [y + 1, 1]
  }
  return today
}

const dayOfWeek = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay()
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** The next date (today or later, and not before it starts) any recurring record is added. */
export function nextRecurringDate(b: BillData, today: string): string | null {
  if (billRepeat(b) === 'monthly') return nextBillDate(b.day, b.from, today)
  const days = b.weekdays ?? []
  if (!days.length) return null
  let d = b.start && b.start > today ? b.start : today
  for (let i = 0; i < 7; i++, d = addDays(d, 1)) if (days.includes(dayOfWeek(d))) return d
  return null
}

/** Roughly how much it adds up to in a month (weekly ones: times a week × 52 / 12). */
export function monthlyAmount(b: BillData): number {
  return billRepeat(b) === 'monthly' ? b.amount : Math.round((b.amount * (b.weekdays?.length ?? 0) * 52) / 12)
}
