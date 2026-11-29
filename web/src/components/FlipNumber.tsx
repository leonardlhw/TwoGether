import { useEffect, useState } from 'react'
import { reducedMotion } from '../lib/motion'

/** One digit tile that flips down to its new value, like an airport board. */
function FlipDigit({ char, delay }: { char: string; delay: number }) {
  const [shown, setShown] = useState(reducedMotion() ? char : /\d/.test(char) ? '0' : char)
  const [flipKey, setFlipKey] = useState(0)
  useEffect(() => {
    if (char === shown) return
    const id = setTimeout(() => {
      setShown(char)
      setFlipKey((k) => k + 1)
    }, delay)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [char])
  if (!/\d/.test(char)) return <span className="flip-sep">{char}</span>
  return (
    <span className="flip-digit">
      <span key={flipKey} className={flipKey ? 'flip-card flipping' : 'flip-card'}>
        {shown}
      </span>
    </span>
  )
}

/** A number on flip tiles; digits flip in one after another when it first shows and when it changes. */
export function FlipNumber({ value, className }: { value: number; className?: string }) {
  const chars = value.toLocaleString().split('')
  return (
    <span className={className ? `flip-number ${className}` : 'flip-number'} aria-label={value.toLocaleString()} role="text">
      {chars.map((c, i) => (
        <FlipDigit key={`${chars.length}-${i}`} char={c} delay={120 + i * 110} />
      ))}
    </span>
  )
}
