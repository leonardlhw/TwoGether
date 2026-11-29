import { useEffect, useState, type ReactNode } from 'react'
import { FoodIcon, HeartIcon, MoneyIcon, MoreIcon, PlanIcon } from '../components/Icons'
import { useLiveStatus } from '../lib/hooks'
import type { Space } from '../lib/types'
import { ComingSoon } from './ComingSoon'
import { MoreScreen } from './more/MoreScreen'
import { UsScreen } from './us/UsScreen'

export type Tab = 'us' | 'plan' | 'money' | 'food' | 'more'

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'us', label: 'Us', icon: <HeartIcon /> },
  { id: 'plan', label: 'Plan', icon: <PlanIcon /> },
  { id: 'money', label: 'Money', icon: <MoneyIcon /> },
  { id: 'food', label: 'Food', icon: <FoodIcon /> },
  { id: 'more', label: 'More', icon: <MoreIcon /> },
]

const TAB_KEY = 'twogether.tab'

function savedTab(): Tab {
  try {
    const t = localStorage.getItem(TAB_KEY)
    if (TABS.some((tab) => tab.id === t)) return t as Tab
  } catch {
    // storage unavailable: start on Us
  }
  return 'us'
}

export function Shell({ space }: { space: Space }) {
  const [tab, setTab] = useState<Tab>(savedTab)
  const live = useLiveStatus()

  useEffect(() => {
    window.scrollTo(0, 0) // each tab opens at its top
    try {
      localStorage.setItem(TAB_KEY, tab)
    } catch {
      // not important
    }
  }, [tab])

  const names = space.members.map((m) => m.displayName).join(' & ')
  const title = tab === 'us' ? names : TABS.find((t) => t.id === tab)!.label

  return (
    <div className="app">
      <header className="topbar">
        <h1>{title}</h1>
        <span className={`live live-${live}`} title="Live updates from your partner">
          {live === 'live' ? 'Live' : live === 'connecting' ? 'Connecting' : 'Offline'}
        </span>
      </header>

      <main className="content">
        {tab === 'us' && <UsScreen space={space} goTo={setTab} />}
        {tab === 'plan' && (
          <ComingSoon step="Step 3 (weeks 5 to 6)" features={['Shared goals with progress', 'Planner and to-dos', 'Shared timetable and free time together']} />
        )}
        {tab === 'money' && (
          <ComingSoon step="Step 2 (weeks 3 to 4)" features={['Log an expense in a few seconds', 'Who owes whom, and settle up', 'Monthly budgets by category']} />
        )}
        {tab === 'food' && (
          <ComingSoon step="Step 2 (weeks 3 to 4)" features={['Our list of favourite places and dishes', 'Lucky spin to decide what to eat', 'Meal history so we do not repeat']} />
        )}
        {tab === 'more' && <MoreScreen space={space} />}
      </main>

      <nav className="tabbar" aria-label="Sections">
        {TABS.map((t) => (
          <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
