/** Ask Us to open my "How are you feeling?" form (from "Do now", a reminder…). */
const EVENT = 'twogether:open-my-mood'

export function openMyMood() {
  window.dispatchEvent(new Event(EVENT))
}

export function onOpenMyMood(listener: () => void): () => void {
  window.addEventListener(EVENT, listener)
  return () => window.removeEventListener(EVENT, listener)
}
