import { useState } from 'react'
import { t } from '../../lib/i18n'
import { formatMoney, monthlyTotals, SETTLE_UP, type ExpenseData, type IncomeData } from '../../lib/money'
import type { Item, Space } from '../../lib/types'
import { TrendChart } from './charts'

/** Our year in money: totals, each month, where it went, and a spreadsheet to download. */
export function YearCard({ expenses, incomes, currency, space }: { expenses: Item<ExpenseData>[]; incomes: Item<IncomeData>[]; currency: string; space: Space }) {
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  // This year: up to this month (no empty future months on the chart).
  const count = year === thisYear ? new Date().getMonth() + 1 : 12
  const months = Array.from({ length: count }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
  const totals = monthlyTotals(expenses, incomes, months)
  const income = totals.reduce((s, m) => s + m.income, 0)
  const spent = totals.reduce((s, m) => s + m.spent, 0)
  const categories = yearCategories(expenses, String(year))
  const name = (id: string) => (id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? ''))

  return (
    <section className="card year-card">
      <div className="card-head">
        <h2>📆 {t('Our year')}</h2>
        <div className="row">
          <button className="button small" onClick={() => setYear(year - 1)} aria-label={t('Previous year')}>
            ‹
          </button>
          <strong>{year}</strong>
          <button className="button small" onClick={() => setYear(year + 1)} disabled={year >= thisYear} aria-label={t('Next year')}>
            ›
          </button>
        </div>
      </div>
      <div className="sleep-stats">
        <div>
          <strong>{formatMoney(income, currency)}</strong>
          <span>{t('Income')}</span>
        </div>
        <div>
          <strong>{formatMoney(spent, currency)}</strong>
          <span>{t('Spending')}</span>
        </div>
        <div>
          <strong className={income - spent < 0 ? 'danger-text' : undefined}>{formatMoney(income - spent, currency)}</strong>
          <span>{t('Left over')}</span>
        </div>
      </div>
      {income + spent > 0 ? (
        <>
          <TrendChart data={totals} currency={currency} />
          {categories.length > 0 && (
            <>
              <p className="recap-sub">{t('Where it went')}</p>
              <ul className="list year-categories">
                {categories.slice(0, 6).map((c) => (
                  <li key={c.category}>
                    <span>{t(c.category)}</span>
                    <span className="muted small">{Math.round((c.amount / Math.max(1, spent)) * 100)}%</span>
                    <strong>{formatMoney(c.amount, currency)}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button className="button" onClick={() => downloadCsv(year, expenses, incomes, name)}>
            ⬇️ {t('Download {year} as a spreadsheet', { year })}
          </button>
        </>
      ) : (
        <p className="muted small">{t('Nothing logged in {year}.', { year })}</p>
      )}
    </section>
  )
}

/** All spending in a year by category (settle-ups left out), biggest first. */
export function yearCategories(expenses: Item<ExpenseData>[], year: string): { category: string; amount: number }[] {
  const by = new Map<string, number>()
  for (const { data } of expenses) {
    if (data.category === SETTLE_UP || !data.date.startsWith(year)) continue
    by.set(data.category, (by.get(data.category) ?? 0) + data.amount)
  }
  return [...by.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount)
}

/** One row per expense and income in the year, oldest first, ready for Excel or Numbers. */
export function yearCsv(year: number, expenses: Item<ExpenseData>[], incomes: Item<IncomeData>[], name: (id: string) => string): string {
  const y = String(year)
  const cell = (v: string | number) => {
    const s = String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const rows: (string | number)[][] = []
  for (const e of expenses) {
    if (!e.data.date.startsWith(y)) continue
    rows.push([e.data.date, 'Spending', (e.data.amount / 100).toFixed(2), e.data.category, e.data.note, name(e.data.paidBy), e.data.split])
  }
  for (const i of incomes) {
    if (!i.data.date.startsWith(y)) continue
    rows.push([i.data.date, 'Income', (i.data.amount / 100).toFixed(2), i.data.category, i.data.note, name(i.owner), ''])
  }
  rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])))
  return [['Date', 'Type', 'Amount', 'Category', 'Note', 'Who', 'Split'], ...rows].map((r) => r.map(cell).join(',')).join('\n')
}

function downloadCsv(year: number, expenses: Item<ExpenseData>[], incomes: Item<IncomeData>[], name: (id: string) => string) {
  // A byte-order mark so Excel reads Chinese notes correctly.
  const blob = new Blob(['﻿' + yearCsv(year, expenses, incomes, name)], { type: 'text/csv;charset=utf-8' })
  const file = new File([blob], `twogether-money-${year}.csv`, { type: 'text/csv' })
  if (navigator.canShare?.({ files: [file] })) {
    navigator.share({ files: [file] }).catch(() => {})
    return
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
