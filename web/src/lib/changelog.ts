import { getLang } from './i18n'

/** One update's notes (public/changelog.json, newest first). Kept short: a line per change. */
export interface ChangeLine {
  en: string
  zh: string
}

export interface ChangeEntry {
  date: string
  new: ChangeLine[]
  fixed: ChangeLine[]
  /** The look of the app changed too ("UI improvements"). */
  ui: boolean
}

/** Always from the server (never the phone's saved copy), so an old version can show the new notes. */
export async function fetchChangelog(): Promise<ChangeEntry[]> {
  try {
    const res = await fetch(`/changelog.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return []
    const list = (await res.json()) as ChangeEntry[]
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function lineText(line: ChangeLine): string {
  return getLang() === 'zh' ? line.zh || line.en : line.en
}
