import { useState } from 'react'
import { CountUp } from '../../lib/motion'
import { Segmented } from '../../components/Segmented'
import { t } from '../../lib/i18n'
import { formatMoney, SETTLE_UP, type ExpenseData } from '../../lib/money'
import type { Item, Space } from '../../lib/types'
import { monthLabel } from './charts'

/** Most categories shown on their own; the rest fold into "Other" so colours stay tellable apart. */
const MAX_SLICES = 6

export interface Slice {
  name: string
  cents: number
  /** 1…6 for its colour (fixed by rank this month), 0 for the folded "Other". */
  color: number
}

/** Spending in a month by category (settle-ups don't count), biggest first, the tail folded into "Other". */
export function categorySlices(expenses: Item<ExpenseData>[], month: string, payer?: string): { total: number; slices: Slice[] } {
  // Colours come from both of us together, so a category keeps its colour when looking at one person.
  if (payer) {
    const colors = new Map(categorySlices(expenses, month).slices.map((x) => [x.name, x.color]))
    const own = categorySlices(expenses.filter((e) => e.data.paidBy === payer), month)
    let other = 0
    const kept: Slice[] = []
    for (const x of own.slices) {
      const color = colors.get(x.name)
      if (color) kept.push({ ...x, color })
      else other += x.cents
    }
    if (other > 0) kept.push({ name: 'Other', cents: other, color: 0 })
    return { total: own.total, slices: kept }
  }
  const by = new Map<string, number>()
  let total = 0
  for (const { data } of expenses) {
    if (data.category === SETTLE_UP || !data.date.startsWith(month)) continue
    by.set(data.category, (by.get(data.category) ?? 0) + data.amount)
    total += data.amount
  }
  const sorted = [...by.entries()].sort((a, b) => b[1] - a[1])
  const head = sorted.length > MAX_SLICES ? sorted.slice(0, MAX_SLICES - 1) : sorted
  const rest = sorted.slice(head.length).reduce((s, [, c]) => s + c, 0)
  const slices: Slice[] = head.map(([name, cents], i) => ({ name, cents, color: i + 1 }))
  if (rest > 0) slices.push({ name: 'Other', cents: rest, color: 0 })
  return { total, slices }
}

/** A donut slice from angle a to b (radians, 0 = 12 o'clock), outer radius R, inner r. */
function arc(a: number, b: number, R: number, r: number, c: number): string {
  const p = (ang: number, rad: number) => `${c + rad * Math.sin(ang)} ${c - rad * Math.cos(ang)}`
  const large = b - a > Math.PI ? 1 : 0
  return `M${p(a, R)}A${R} ${R} 0 ${large} 1 ${p(b, R)}L${p(b, r)}A${r} ${r} 0 ${large} 0 ${p(a, r)}Z`
}

/** Where our money went this month, as a donut by category: both of us, or one of us. Tap a slice for its numbers. */
export function CategoryPie({ list, space, month, currency }: { list: Item<ExpenseData>[]; space: Space; month: string; currency: string }) {
  const partner = space.members.find((m) => m.id !== space.me) ?? null
  const [who, setWho] = useState<string>('both')
  const [active, setActive] = useState<string | null>(null)
  const { total, slices } = categorySlices(list, month, who === 'both' ? undefined : who)
  const picked = slices.find((s) => s.name === active) ?? null
  const pct = (c: number) => (total ? Math.round((c / total) * 100) : 0)

  const size = 200
  const c = size / 2
  let at = 0
  const paths = slices.map((s) => {
    const sweep = (s.cents / total) * Math.PI * 2
    // A single category is a full ring: two halves, since one arc can't close on itself.
    const d = slices.length === 1 ? `${arc(0, Math.PI, 92, 58, c)}${arc(Math.PI, Math.PI * 2, 92, 58, c)}` : arc(at, at + sweep, 92, 58, c)
    at += sweep
    return { s, d }
  })

  return (
    <section className="card category-pie">
      <h2>🥧 {t('Where the money went')}</h2>
      {partner && (
        <Segmented
          label={t('Whose spending')}
          value={who}
          onChange={(v) => {
            setWho(v)
            setActive(null)
          }}
          options={[
            { value: 'both', label: t('Both of us') },
            { value: space.me, label: t('Me') },
            { value: partner.id, label: partner.displayName },
          ]}
        />
      )}
      {total === 0 ? (
        <p className="muted small">{t('No spending in {month} yet.', { month: monthLabel(month, true) })}</p>
      ) : (
        <div className="pie-wrap">
          <svg key={`pie-${who}-${month}`} viewBox={`0 0 ${size} ${size}`} className="pie" role="img" aria-label={slices.map((s) => `${t(s.name)} ${pct(s.cents)}%`).join(', ')}>
            {paths.map(({ s, d }, i) => (
              <path
                key={s.name}
                d={d}
                style={{ '--i': i } as React.CSSProperties}
                className={`pie-slice cat-${s.color}${active && active !== s.name ? ' dim' : ''}${active === s.name ? ' on' : ''}`}
                onClick={() => setActive(active === s.name ? null : s.name)}
                onMouseEnter={() => setActive(s.name)}
              />
            ))}
            <text x={c} y={c - 6} textAnchor="middle" className="pie-label">
              {picked ? t(picked.name) : t('Total')}
            </text>
            <text x={c} y={c + 14} textAnchor="middle" className="pie-total">
              <CountUp value={picked ? picked.cents : total} format={(n) => formatMoney(Math.round(n), currency)} ms={500} />
            </text>
            {picked && (
              <text x={c} y={c + 32} textAnchor="middle" className="pie-label">
                {pct(picked.cents)}%
              </text>
            )}
          </svg>
          <ul className="pie-legend" key={`legend-${who}-${month}`}>
            {slices.map((s, i) => (
              <li key={s.name} style={{ '--i': i } as React.CSSProperties}>
                <button className={active === s.name ? 'active' : undefined} onClick={() => setActive(active === s.name ? null : s.name)} aria-pressed={active === s.name}>
                  <i className={`swatch cat-${s.color}`} aria-hidden />
                  <span className="pie-name">{t(s.name)}</span>
                  <span className="muted">{pct(s.cents)}%</span>
                  <span className="num">{formatMoney(s.cents, currency)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="muted small chart-note">{t('All spending in {month}, by who paid (settling up doesn’t count).', { month: monthLabel(month, true) })}</p>
    </section>
  )
}
