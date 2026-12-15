/**
 * Small helpers for cooking: find the times in a step ("simmer 20 min", "煮 1.5 小时") so it can
 * offer a one-tap timer, and read steps aloud.
 */

/** The times a step mentions, in minutes (a range like 8–10 min gives 8: check early, add more). */
export function stepTimers(text: string): number[] {
  const s = text.replace(/(\d)½/g, '$1.5').replace(/½/g, '0.5')
  const found: number[] = []
  const re = /(\d+(?:\.\d+)?)\s*(?:[–\-~]\s*\d+(?:\.\d+)?\s*)?(minutes?|mins?|hours?|hrs?|分钟|小时)/gi
  for (const m of s.matchAll(re)) {
    const n = Number(m[1])
    const unit = m[2].toLowerCase()
    const min = unit.startsWith('h') || unit === '小时' ? n * 60 : n
    if (min >= 1 && min <= 240 && !found.includes(min)) found.push(min)
  }
  return found
}

/** "20 min", "1 h 30 min" */
export function minutesText(min: number, lang: 'en' | 'zh'): string {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  if (lang === 'zh') return h ? `${h} 小时${m ? ` ${m} 分钟` : ''}` : `${m} 分钟`
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`
}

export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

/** Read text aloud in the app's language (stops anything still being read). */
export function speak(text: string, lang: 'en' | 'zh') {
  if (!canSpeak) return
  const synth = window.speechSynthesis
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = lang === 'zh' ? 'zh-CN' : 'en-GB'
  const voices = synth.getVoices()
  const voice = voices.find((v) =>
    v.lang
      .replace('_', '-')
      .toLowerCase()
      .startsWith(lang === 'zh' ? 'zh' : 'en'),
  )
  if (voice) u.voice = voice
  u.rate = lang === 'zh' ? 0.95 : 0.98
  synth.speak(u)
}

export function stopSpeaking() {
  if (canSpeak) window.speechSynthesis.cancel()
}
