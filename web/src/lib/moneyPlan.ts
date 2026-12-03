import type { Item } from './types'

/**
 * Money I expect to collect or to spend soon ("Ali pays me back ~RM 50", "car service ~RM 300"):
 * a reminder of what's coming, so I know what my balance will be. The amount can be a guess, or
 * not known yet. When it happens, it becomes a normal income / expense record. Whose = the owner.
 */
export interface MoneyPlanData {
  type: 'in' | 'out'
  /** Cents; null when I don't know yet. */
  amount: number | null
  /** The amount is a guess ("about"). */
  approx?: boolean
  note: string
  category: string
  /** When I expect it (optional). */
  due?: string | null
  /** The account it will go into / come out of (optional). */
  accountId?: string | null
}

export interface PlanTotals {
  /** Known amounts added up (cents). */
  in: number
  out: number
  /** How many of each, and whether any is a guess or unknown. */
  inCount: number
  outCount: number
  inUnsure: boolean
  outUnsure: boolean
}

/** What one person (or both of us, with no owner) expects to collect and to spend. */
export function planTotals(plans: Item<MoneyPlanData>[], owner?: string): PlanTotals {
  const out: PlanTotals = { in: 0, out: 0, inCount: 0, outCount: 0, inUnsure: false, outUnsure: false }
  for (const p of plans) {
    if (owner && p.owner !== owner) continue
    const unsure = p.data.amount == null || !!p.data.approx
    if (p.data.type === 'in') {
      out.in += p.data.amount ?? 0
      out.inCount++
      out.inUnsure ||= unsure
    } else {
      out.out += p.data.amount ?? 0
      out.outCount++
      out.outUnsure ||= unsure
    }
  }
  return out
}

/** Soonest first; ones with no date after those with one. */
export function sortPlans(plans: Item<MoneyPlanData>[]): Item<MoneyPlanData>[] {
  return [...plans].sort((a, b) => (a.data.due || '9999').localeCompare(b.data.due || '9999') || a.createdAt.localeCompare(b.createdAt))
}

/**
 * Each person's part of what we saved in a month (their income minus what they paid), and their
 * share of it in percent. Only people who saved something get a share; if nobody did, all get 0.
 */
export function savingShares(people: { id: string; income: number; spent: number }[]) {
  const saved = people.map((p) => ({ id: p.id, saved: p.income - p.spent }))
  const positive = saved.reduce((s, p) => s + Math.max(0, p.saved), 0)
  return saved.map((p) => ({ ...p, pct: positive > 0 ? Math.round((Math.max(0, p.saved) / positive) * 100) : 0 }))
}

/** Two amounts as percentages of their sum (both 0 → 50 / 50 so the bar is even); sums to 100. */
export function splitPct(a: number, b: number): [number, number] {
  const x = Math.max(0, a)
  const y = Math.max(0, b)
  if (x + y === 0) return [50, 50]
  const left = Math.round((x / (x + y)) * 100)
  return [left, 100 - left]
}
