/** "Open this screen ready to add something": the Quick-add button leaves a note, the screen picks it up. */
const KEY = 'twogether.intent'

export type Intent = 'add-expense' | 'add-todo' | 'add-meal' | 'add-ask'

export function setIntent(intent: Intent) {
  try {
    sessionStorage.setItem(KEY, intent)
  } catch {
    // the screen just opens normally
  }
}

export function takeIntent(intent: Intent): boolean {
  try {
    if (sessionStorage.getItem(KEY) !== intent) return false
    // Cleared just after, so a screen that starts up twice still sees it both times.
    setTimeout(() => sessionStorage.removeItem(KEY), 0)
    return true
  } catch {
    return false
  }
}
