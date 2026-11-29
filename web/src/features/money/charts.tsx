import { useState } from 'react'
import { getLang, t } from '../../lib/i18n'
import { formatMoney } from '../../lib/money'

/** "Nov" / "11月" for 'YYYY-MM'. */
export function monthLabel(month: string, withYear = false): string {
  const [y, m] = month.split('-').map(Number)
  if (getLang() === 'zh') return `${withYear ? `${y}年` : ''}${m}月`
  const name = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]
  return withYear ? `${name} ${y}` : name
}

/** A round number at or above `value` (1, 2 or 5 × a power of ten), so axis ticks read cleanly. */
function niceMax(value: number): number {
  if (value <= 0) return 100
  const power = 10 ** Math.floor(Math.log10(value))
  for (const step of [1, 2, 5, 10]) if (step * power >= value) return step * power
  return 10 * power
}

/** "1.5k" style, for axis ticks only; tooltips show exact amounts. */
function compact(cents: number): string {
  const v = cents / 100
  if (v >= 1000) return `${(v / 1000).toFixed(v >= 10000 ? 0 : 1).replace(/\.0$/, '')}k`
  return String(Math.round(v))
}

/** A bar with a 4px rounded top, standing on the baseline. */
function barPath(x: number, y: number, w: number, h: number): string {
  if (h <= 0) return ''
  const r = Math.min(4, w / 2, h)
  return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`
}

export function Legend() {
  return (
    <div className="legend">
      <span>
        <i className="swatch income" /> {t('Income')}
      </span>
      <span>
        <i className="swatch spent" /> {t('Spending')}
      </span>
    </div>
  )
}

export interface MonthTotal {
  month: string
  income: number
  spent: number
}

/** Grouped bars: our income and spending for each of the last months. Tap or hover a month for exact numbers. */
export function TrendChart({ data, currency }: { data: MonthTotal[]; currency: string }) {
  const [active, setActive] = useState<number | null>(null)
  const W = 340
  const H = 190
  const left = 34
  const right = 6
  const top = 10
  const bottom = 24
  const plotW = W - left - right
  const plotH = H - top - bottom
  const max = niceMax(Math.max(...data.map((d) => Math.max(d.income, d.spent)), 0))
  const y = (v: number) => top + plotH - (v / max) * plotH
  const groupW = plotW / data.length
  const barW = Math.min(14, (groupW - 10) / 2)
  const ticks = [0, max / 2, max]
  const shown = active ?? data.length - 1
  const current = data[shown]

  return (
    <div className="chart">
      <Legend />
      <div className="chart-readout" aria-live="polite">
        <strong>{monthLabel(current.month, true)}</strong>
        <span>
          <i className="swatch income" /> {formatMoney(current.income, currency)}
        </span>
        <span>
          <i className="swatch spent" /> {formatMoney(current.spent, currency)}
        </span>
        <span className="muted">
          {t('Left over')} {formatMoney(current.income - current.spent, currency)}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={t('Income and spending by month')} onMouseLeave={() => setActive(null)}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={left} x2={W - right} y1={y(tick)} y2={y(tick)} className={tick === 0 ? 'axis' : 'grid'} />
            <text x={left - 6} y={y(tick) + 3.5} textAnchor="end" className="tick">
              {compact(tick)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const gx = left + i * groupW
          const cx = gx + groupW / 2
          const isActive = i === shown
          return (
            <g key={d.month} className={isActive ? 'group active' : 'group'}>
              {isActive && <rect x={gx + 2} y={top} width={groupW - 4} height={plotH} rx={6} className="hover-band" />}
              <path d={barPath(cx - barW - 1, y(d.income), barW, top + plotH - y(d.income))} className="bar-income" />
              <path d={barPath(cx + 1, y(d.spent), barW, top + plotH - y(d.spent))} className="bar-spent" />
              <text x={cx} y={H - 8} textAnchor="middle" className={isActive ? 'tick strong' : 'tick'}>
                {monthLabel(d.month)}
              </text>
              {/* Hit target: the whole column, bigger than the bars. */}
              <rect
                x={gx}
                y={0}
                width={groupW}
                height={H}
                fill="transparent"
                onMouseEnter={() => setActive(i)}
                onClick={() => setActive(i)}
              />
            </g>
          )
        })}
      </svg>
      <details className="table-view">
        <summary>{t('Show as table')}</summary>
        <table>
          <thead>
            <tr>
              <th>{t('Month')}</th>
              <th>{t('Income')}</th>
              <th>{t('Spending')}</th>
              <th>{t('Left over')}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.month}>
                <td>{monthLabel(d.month, true)}</td>
                <td>{formatMoney(d.income, currency)}</td>
                <td>{formatMoney(d.spent, currency)}</td>
                <td>{formatMoney(d.income - d.spent, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}

export interface PersonTotal {
  name: string
  income: number
  spent: number
}

/** Each of us side by side: income and spending as bars on one shared scale, with the amounts written out. */
export function PersonCompare({ people, currency }: { people: PersonTotal[]; currency: string }) {
  const max = Math.max(...people.flatMap((p) => [p.income, p.spent]), 1)
  return (
    <div className="chart">
      <Legend />
      <div className="compare">
        {people.map((p) => (
          <div key={p.name} className="compare-person">
            <p className="compare-name">{p.name}</p>
            <div className="compare-row">
              <span className="hbar" aria-hidden>
                <span className="income" style={{ width: `${(p.income / max) * 100}%` }} />
              </span>
              <span className="num">{formatMoney(p.income, currency)}</span>
            </div>
            <div className="compare-row">
              <span className="hbar" aria-hidden>
                <span className="spent" style={{ width: `${(p.spent / max) * 100}%` }} />
              </span>
              <span className="num">{formatMoney(p.spent, currency)}</span>
            </div>
            <p className="muted small">
              {t('Left over')}: <strong className={p.income - p.spent < 0 ? 'negative' : ''}>{formatMoney(p.income - p.spent, currency)}</strong>
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
