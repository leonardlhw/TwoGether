import { useEffect, useRef, useState } from 'react'

const COLORS = ['#e8576b', '#f39c6b', '#f6c667', '#7cc6a4', '#6fa8dc', '#b48ad8']
const SPIN_MS = 3200

/**
 * A wheel of fortune. When `pick` changes, it spins several turns and stops with
 * segment `pick.index` under the pointer at the top, then calls onDone.
 */
export function Wheel({ labels, pick, onDone }: { labels: string[]; pick: { index: number; turn: number } | null; onDone: () => void }) {
  const [rotation, setRotation] = useState(0)
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  const n = Math.max(labels.length, 1)
  const seg = 360 / n

  useEffect(() => {
    if (!pick) return
    setRotation((prev) => {
      // Segment i spans [i*seg, (i+1)*seg] clockwise from the top; turn so its middle sits at the top.
      const target = 360 - (pick.index + 0.5) * seg
      const current = ((prev % 360) + 360) % 360
      return prev + 5 * 360 + ((target - current + 360) % 360)
    })
    const timer = setTimeout(() => doneRef.current(), SPIN_MS)
    return () => clearTimeout(timer)
  }, [pick?.turn]) // spin once per new pick

  const r = 100
  const point = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180
    return [r + r * Math.cos(rad), r + r * Math.sin(rad)]
  }

  return (
    <div className="wheel-wrap">
      <div className="wheel-pointer" aria-hidden />
      <svg
        className="wheel"
        viewBox="0 0 200 200"
        style={{ transform: `rotate(${rotation}deg)`, transitionDuration: `${SPIN_MS}ms` }}
        role="img"
        aria-label={labels.join(', ')}
      >
        {labels.length === 1 ? (
          <circle cx={r} cy={r} r={r} fill={COLORS[0]} />
        ) : (
          labels.map((_, i) => {
            const [x1, y1] = point(i * seg)
            const [x2, y2] = point((i + 1) * seg)
            const large = seg > 180 ? 1 : 0
            // Avoid the last segment matching the first one's colour.
            const color = i === n - 1 && n % COLORS.length === 1 ? COLORS[1] : COLORS[i % COLORS.length]
            return <path key={i} d={`M${r} ${r} L${x1} ${y1} A${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`} fill={color} stroke="#fff" strokeWidth="1" />
          })
        )}
        {labels.map((label, i) => (
          <text
            key={i}
            x={r}
            y={r}
            // Labels on the left half would read upside down, so turn those round.
            transform={`rotate(${(i + 0.5) * seg - 90} ${r} ${r}) translate(${r * 0.56} 0)${(i + 0.5) * seg > 180 ? ` rotate(180 ${r} ${r})` : ''}`}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={n > 8 ? 7 : 9}
            fontWeight={600}
            fill="#fff"
          >
            {label.length > 14 ? `${label.slice(0, 13)}…` : label}
          </text>
        ))}
        <circle cx={r} cy={r} r={12} fill="#fff" />
      </svg>
    </div>
  )
}
