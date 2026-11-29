import { useEffect, useState, type ReactNode } from 'react'
import { FoodIcon, HeartIcon, MoneyIcon, MoreIcon, PawIcon, PlanIcon } from '../components/Icons'
import { useLiveStatus } from '../lib/hooks'
import type { Space } from '../lib/types'
import { FoodScreen } from './food/FoodScreen'
import { MoneyScreen } from './money/MoneyScreen'
import { PetsScreen } from './pets/PetsScreen'
import { PlanScreen } from './plan/PlanScreen'
import { MoreScreen } from './more/MoreScreen'
import { MoodBurst } from './us/MoodBurst'
import { UsScreen } from './us/UsScreen'
import { t } from '../lib/i18n'

export type Tab = 'us' | 'plan' | 'money' | 'food' | 'pets' | 'more'

const TABS: { id: Tab; label: () => string; icon: ReactNode }[] = [
  { id: 'us', label: () => t('Us'), icon: <HeartIcon /> },
  { id: 'plan', label: () => t('Plan'), icon: <PlanIcon /> },
  { id: 'money', label: () => t('Money'), icon: <MoneyIcon /> },
  { id: 'food', label: () => t('Food'), icon: <FoodIcon /> },
  { id: 'pets', label: () => t('Pets'), icon: <PawIcon /> },
  { id: 'more', label: () => t('More'), icon: <MoreIcon /> },
]

const TAB_KEY = 'twogether.tab'

function savedTab(): Tab {
  try {
    const saved = localStorage.getItem(TAB_KEY)
    if (TABS.some((tab) => tab.id === saved)) return saved as Tab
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
  const title = tab === 'us' ? names : TABS.find((x) => x.id === tab)!.label()

  return (
    <div className="app">
      <header className="topbar">
        <h1>{title}</h1>
        <span className={`live live-${live}`} title={t('Live updates from your partner')}>
          {live === 'live' ? t('Live') : live === 'connecting' ? t('Connecting') : t('Offline')}
        </span>
      </header>

      <main className="content">
        {tab === 'us' && <UsScreen space={space} goTo={setTab} />}
        {tab === 'plan' && <PlanScreen space={space} />}
        {tab === 'money' && <MoneyScreen space={space} />}
        {tab === 'food' && <FoodScreen />}
        {tab === 'pets' && <PetsScreen space={space} />}
        {tab === 'more' && <MoreScreen space={space} />}
      </main>

      <MoodBurst space={space} />

      <nav className="tabbar" aria-label={t('Sections')}>
        {TABS.map((x) => (
          <button key={x.id} aria-current={tab === x.id ? 'page' : undefined} onClick={() => setTab(x.id)}>
            {x.icon}
            <span>{x.label()}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
