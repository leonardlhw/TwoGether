import { zh } from './zh'

/**
 * English / Simplified Chinese. Write text in English and wrap it in t(text); the Chinese is
 * looked up in zh.ts. `{name}` placeholders are filled from `vars`.
 * A test (i18n.test.ts) fails if any wrapped text has no Chinese translation.
 */

export type Lang = 'en' | 'zh'

const KEY = 'twogether.lang'
const listeners = new Set<() => void>()

function initial(): Lang {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'en' || saved === 'zh') return saved
  } catch {
    // no storage: fall back to the browser language
  }
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

let lang: Lang = initial()

export function getLang(): Lang {
  return lang
}

/**
 * The locale for dates and times written by the browser (toLocaleDateString…): the app's language,
 * not the phone's, so a Chinese app on an English phone says "12月6日 周日" and not "Sun, Dec 6".
 */
export function appLocale(): string {
  if (lang === 'zh') return 'zh-CN'
  const phone = typeof navigator !== 'undefined' ? navigator.language : ''
  return phone?.toLowerCase().startsWith('en') ? phone : 'en-GB'
}

export function setLang(next: Lang): void {
  lang = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // not saved, still switches for now
  }
  document.documentElement.lang = next === 'zh' ? 'zh-Hans' : 'en'
  listeners.forEach((l) => l())
}

export function onLangChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function t(text: string, vars?: Record<string, string | number>): string {
  let out = lang === 'zh' ? (zh[text] ?? text) : text
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v))
  return out
}
