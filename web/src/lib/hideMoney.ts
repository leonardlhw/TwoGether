import { useSyncExternalStore } from 'react'
import { formatMoney } from './money'

/**
 * Balances hidden behind ••••, like banking and e-wallet apps, until I tap the eye. Per phone
 * (someone looking over my shoulder is a this-phone thing), hidden until I choose to show them.
 */
const KEY = 'twogether.showBalances'
const listeners = new Set<() => void>()

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

let shown = read()

export function setBalancesShown(next: boolean) {
  shown = next
  try {
    localStorage.setItem(KEY, next ? '1' : '0')
  } catch {
    // private mode: just for now
  }
  listeners.forEach((l) => l())
}

/** Whether balances are shown, and a way to flip it (every screen updates together). */
export function useBalancesShown(): [boolean, () => void] {
  const value = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => shown,
  )
  return [value, () => setBalancesShown(!value)]
}

/** "RM ••••••" in place of an amount. */
export const hiddenMoney = (currency: string) => `${currency} ••••••`

/** formatMoney for a balance: the amount when shown, "RM ••••••" when hidden. */
export function useBalanceText(currency: string): (cents: number) => string {
  const [on] = useBalancesShown()
  return (cents) => (on ? formatMoney(cents, currency) : hiddenMoney(currency))
}
