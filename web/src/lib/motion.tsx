import { useEffect, useRef, useState } from 'react'
import { playSound } from './sound'

/** The phone's "Reduce Motion" setting. Every effect here stays still when it is on. */
export function reducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/** A tiny buzz where the phone allows it (Android; iPhones ignore it). */
export function haptic(ms = 12) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    // not supported
  }
}

type From = Element | { x: number; y: number } | null | undefined

function originOf(from: From): { x: number; y: number } {
  if (!from) return { x: innerWidth / 2, y: innerHeight / 2.4 }
  if ('getBoundingClientRect' in from) {
    const r = from.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }
  return from
}

function layer(): HTMLDivElement {
  const div = document.createElement('div')
  div.className = 'fx-layer'
  div.setAttribute('aria-hidden', 'true')
  document.body.appendChild(div)
  return div
}

/** A burst of emoji that fly out and fall, from an element (or the middle of the screen). */
export function celebrate(emojis: string[], from?: From, count = 18) {
  haptic(30)
  playSound(count >= 18 ? 'celebrate' : 'tap')
  if (reducedMotion() || !emojis.length) return
  const { x, y } = originOf(from)
  const fx = layer()
  for (let i = 0; i < count; i++) {
    const s = document.createElement('span')
    const angle = Math.random() * Math.PI * 2
    const power = 70 + Math.random() * 120
    s.textContent = emojis[i % emojis.length]
    s.style.setProperty('--x', `${x}px`)
    s.style.setProperty('--y', `${y}px`)
    s.style.setProperty('--dx', `${Math.cos(angle) * power}px`)
    s.style.setProperty('--up', `${Math.min(-30, Math.sin(angle) * power - 60)}px`)
    s.style.setProperty('--r', `${(Math.random() - 0.5) * 540}deg`)
    s.style.setProperty('--s', `${1 + Math.random() * 0.9}rem`)
    s.style.animationDelay = `${Math.random() * 90}ms`
    s.className = 'fx-confetti'
    fx.appendChild(s)
  }
  setTimeout(() => fx.remove(), 1700)
}

/**
 * A reaction, like on Instagram stories: one emoji pops up from the button and floats away,
 * with a few small ones rising beside it. Gentle enough not to cover what you're looking at.
 */
export function popReaction(emoji: string, from?: From) {
  haptic(15)
  playSound('tap')
  if (reducedMotion()) return
  const { x, y } = originOf(from)
  const fx = layer()
  const parts = [{ dx: 0, s: 2.6, delay: 0, main: true }, ...[-34, -14, 14, 34].map((dx, i) => ({ dx, s: 1.1, delay: 70 + i * 50, main: false }))]
  for (const p of parts) {
    const el = document.createElement('span')
    el.textContent = emoji
    el.className = p.main ? 'fx-react main' : 'fx-react'
    el.style.setProperty('--x', `${x}px`)
    el.style.setProperty('--y', `${y}px`)
    el.style.setProperty('--dx', `${p.dx}px`)
    el.style.setProperty('--s', `${p.s}rem`)
    el.style.animationDelay = `${p.delay}ms`
    fx.appendChild(el)
  }
  setTimeout(() => fx.remove(), 1400)
}

/** Text that floats up from an element and fades, like "+250 ml". */
export function floatText(text: string, from?: From) {
  if (reducedMotion()) return
  const { x, y } = originOf(from)
  const fx = layer()
  const s = document.createElement('span')
  s.className = 'fx-float'
  s.textContent = text
  s.style.setProperty('--x', `${x}px`)
  s.style.setProperty('--y', `${y}px`)
  fx.appendChild(s)
  setTimeout(() => fx.remove(), 1100)
}

/** Counts smoothly from the last value shown to the new one (from 0 the first time). */
export function useCountUp(target: number, ms = 900): number {
  const [shown, setShown] = useState(() => (reducedMotion() ? target : 0))
  const from = useRef(shown)
  useEffect(() => {
    if (reducedMotion()) {
      setShown(target)
      return
    }
    const start = performance.now()
    const begin = from.current
    let frame = 0
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / ms)
      const eased = 1 - Math.pow(1 - p, 3)
      const value = begin + (target - begin) * eased
      from.current = value
      setShown(value)
      if (p < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target, ms])
  return shown
}

/** A number that counts up when it appears or changes. */
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString(), ms }: { value: number; format?: (n: number) => string; ms?: number }) {
  return <>{format(useCountUp(value, ms))}</>
}
