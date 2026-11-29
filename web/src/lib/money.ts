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
}

export interface BudgetData {
  /** Monthly budget for shared spending, in cents. 0 means no budget. */
  monthly: number
  currency: string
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
