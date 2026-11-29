/** Shimmering placeholder rows while a list loads (instead of a blank space or "nothing yet"). */
export function Skeleton({ rows = 3, card = false }: { rows?: number; card?: boolean }) {
  const lines = (
    <div className="skeleton" aria-busy="true" aria-label="…">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton-row">
          <span className="skeleton-dot" />
          <span className="skeleton-lines">
            <span className="skeleton-line" style={{ width: `${70 - (i % 3) * 12}%` }} />
            <span className="skeleton-line short" />
          </span>
        </div>
      ))}
    </div>
  )
  return card ? <section className="card">{lines}</section> : lines
}
