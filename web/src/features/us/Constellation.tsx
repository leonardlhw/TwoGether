import type { Zodiac } from './zodiac'

/** A star sign drawn as a glowing, twinkling constellation. */
export function Constellation({ sign, delay = 0 }: { sign: Zodiac; delay?: number }) {
  return (
    <svg viewBox="-6 -6 112 112" className="constellation" aria-hidden>
      <g className="constellation-lines">
        {sign.lines.map(([a, b], i) => (
          <line key={i} x1={sign.stars[a][0]} y1={sign.stars[a][1]} x2={sign.stars[b][0]} y2={sign.stars[b][1]} style={{ animationDelay: `${delay + i * 0.12}s` }} />
        ))}
      </g>
      {sign.stars.map(([x, y], i) => (
        <g key={i} className="constellation-star" style={{ animationDelay: `${delay + i * 0.35}s` }}>
          <circle cx={x} cy={y} r="7" className="star-glow" />
          <circle cx={x} cy={y} r="2.6" className="star-core" />
        </g>
      ))}
    </svg>
  )
}
