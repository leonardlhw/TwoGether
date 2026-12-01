/**
 * Pop-ups that can turn up on any screen (good morning, a letter, a Can I? request, an answer) take turns: each
 * one renders into its own slot, the slots sit in priority order, and CSS shows only the first
 * slot that has something in it. Closing it lets the next one through.
 */
const ORDER = ['wake', 'letter', 'ask-incoming', 'ask-result'] as const
export type PopupName = (typeof ORDER)[number]

const slots = new Map<PopupName, HTMLElement>()

export function popupSlot(name: PopupName): HTMLElement {
  if (!slots.size) {
    for (const n of ORDER) {
      const el = document.createElement('div')
      el.className = 'popup-slot'
      el.dataset.popup = n
      document.body.appendChild(el)
      slots.set(n, el)
    }
  }
  return slots.get(name)!
}
