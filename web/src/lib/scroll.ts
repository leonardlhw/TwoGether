/**
 * Only the middle of the app scrolls (between the top bar and the tab bar), so the scroll bar
 * stays beside the content instead of running down the whole screen. These helpers find it.
 */
export function scroller(): HTMLElement {
  return (document.querySelector('main.content') as HTMLElement | null) ?? (document.scrollingElement as HTMLElement) ?? document.documentElement
}

export function scrollTop(): number {
  return scroller().scrollTop
}

export function scrollToTop() {
  scroller().scrollTo(0, 0)
}

/** To the very end, so the newest chat message sits just above the message box. */
export function scrollToBottom(smooth = false) {
  const el = scroller()
  el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
}

export function nearBottom(px: number): boolean {
  const el = scroller()
  return el.scrollTop + el.clientHeight >= el.scrollHeight - px
}

/** Any scrolling inside the app (scroll events don't bubble, so listen while capturing). */
export function onAnyScroll(listener: () => void): () => void {
  document.addEventListener('scroll', listener, { capture: true, passive: true })
  return () => document.removeEventListener('scroll', listener, { capture: true })
}
