import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { getLang } from '../lib/i18n'
import { bannerRecently, markBanner } from '../lib/bannerClock'
import { onNotice, type Notice } from '../lib/live'
import type { Tab } from '../features/Shell'

/** Which page a notification is about (its tag), for tapping the banner. */
const PAGE: Record<string, Tab> = {
  chat: 'chat',
  letter: 'letters',
  ask: 'asks',
  chores: 'chores',
  meal: 'food',
  bill: 'money',
  budget: 'money',
  todo: 'plan',
  mood: 'us',
  sleep: 'sleep',
  memory: 'memories',
  moment: 'moments',
  notes: 'notes',
  money: 'money',
}

/**
 * While I'm using the app, notifications don't buzz the phone: they slide down here instead, for
 * 4 seconds. Tap one to go there. Chat messages while I'm already in the chat aren't shown at all.
 */
export function InAppNotice({ tab, goTo }: { tab: Tab; goTo: (tab: Tab) => void }) {
  const [notice, setNotice] = useState<(Notice & { id: number }) | null>(null)
  useEffect(
    () =>
      onNotice((n) => {
        if (n.tag === 'chat' && tab === 'chat') return
        // The banner for my partner's new item usually shows the same thing a moment later: let it.
        window.setTimeout(() => {
          if (!bannerRecently(5000)) {
            markBanner()
            setNotice({ ...n, id: Date.now() })
          }
        }, 1200)
      }),
    [tab],
  )
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])
  if (!notice) return null
  const zh = getLang() === 'zh'
  const page = PAGE[notice.tag]
  return createPortal(
    <button
      key={notice.id}
      className="in-app-notice"
      role="status"
      onClick={() => {
        setNotice(null)
        if (page) goTo(page)
      }}
    >
      <strong>{zh ? notice.titleZh : notice.titleEn}</strong>
      {(zh ? notice.bodyZh : notice.bodyEn) && <span>{zh ? notice.bodyZh : notice.bodyEn}</span>}
    </button>,
    document.body,
  )
}
