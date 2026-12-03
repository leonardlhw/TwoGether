import { useState } from 'react'

const KEY = 'twogether.open.'

/** A card that starts folded; this phone remembers when I open it (and close it again). */
export function useFolded(name: string): [boolean, (open: boolean) => void] {
  const [open, setOpenState] = useState(() => {
    try {
      return localStorage.getItem(KEY + name) === '1'
    } catch {
      return false
    }
  })
  const setOpen = (v: boolean) => {
    setOpenState(v)
    try {
      if (v) localStorage.setItem(KEY + name, '1')
      else localStorage.removeItem(KEY + name)
    } catch {
      // remembered until the app closes
    }
  }
  return [open, setOpen]
}
