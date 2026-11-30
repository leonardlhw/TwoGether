import { scrollToTop } from '../lib/scroll'
import { useEffect, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { haptic, reducedMotion } from '../lib/motion'
import { ChatIcon, FoodIcon, GearIcon, HeartIcon, MoneyIcon, PawIcon, PlanIcon } from '../components/Icons'
import { useItems, useLiveStatus } from '../lib/hooks'
import { useSyncTimeZone } from '../lib/prefs'
import { PullToRefresh } from '../components/PullToRefresh'
import { t } from '../lib/i18n'
import type { Space } from '../lib/types'
import { ChatPresence, ChatScreen, unreadCount, type ChatData } from './chat/ChatScreen'
import { markChat, statusOf, type ChatStatusData } from './chat/chatStatus'
import { BodyScreen } from './body/BodyScreen'
import { FoodScreen } from './food/FoodScreen'
import { HabitsScreen } from './habits/HabitsScreen'
import { LettersScreen } from './letters/LettersScreen'
import { MemoriesScreen } from './memories/MemoriesScreen'
import { MoneyScreen } from './money/MoneyScreen'
import { LeaveBanner } from './more/LeaveBanner'
import { InAppBanner } from '../components/InAppBanner'
import { PermissionBanner } from '../components/PermissionBanner'
import { MoreScreen } from './more/MoreScreen'
import { FloatingPets } from './pets/FloatingPet'
import { PetsScreen } from './pets/PetsScreen'
import { ShoppingScreen } from './shopping/ShoppingScreen'
import { WishesScreen } from './wishes/WishesScreen'
import { MakeupScreen } from './makeup/MakeupScreen'
import { BucketScreen } from './bucket/BucketScreen'
import { ChoresScreen } from './chores/ChoresScreen'
import { SleepScreen } from './sleep/SleepScreen'
import { SearchScreen } from './search/SearchScreen'
import { AlbumScreen } from './album/AlbumScreen'
import { TripsScreen } from './trips/TripsScreen'
import { MonthRecapScreen } from './recap/MonthRecapScreen'
import { MatchScreen } from './match/MatchScreen'
import { QuestionsScreen } from './question/QuestionCard'
import { DrawTogether } from './draw/DrawTogether'
import { BadgesScreen } from './badges/BadgesScreen'
import { TouchOverlay } from './touch/LiveTouch'
import { AvatarScreen } from './avatar/AvatarScreen'
import { NotificationBell } from './inbox/NotificationBell'
import { MomentsScreen } from './moments/MomentsScreen'
import { PlanScreen } from './plan/PlanScreen'
import { MoodBurst } from './us/MoodBurst'
import { UsScreen } from './us/UsScreen'

/** Tabs in the bottom bar, plus pages opened from them (settings, memories, letters). */
export type Tab = 'us' | 'chat' | 'plan' | 'money' | 'food' | 'pets' | 'more' | 'memories' | 'letters' | 'habits' | 'body' | 'shopping' | 'wishes' | 'makeup' | 'moments' | 'bucket' | 'chores' | 'sleep' | 'search' | 'album' | 'trips' | 'recap' | 'match' | 'questions' | 'draw' | 'badges' | 'avatar'

const TABS: { id: Tab; label: () => string; icon: ReactNode }[] = [
  { id: 'us', label: () => t('Us'), icon: <HeartIcon /> },
  { id: 'chat', label: () => t('Chat'), icon: <ChatIcon /> },
  { id: 'plan', label: () => t('Plan'), icon: <PlanIcon /> },
  { id: 'money', label: () => t('Money'), icon: <MoneyIcon /> },
  { id: 'food', label: () => t('Food'), icon: <FoodIcon /> },
  { id: 'pets', label: () => t('Pets'), icon: <PawIcon /> },
]

const PAGE_TITLES: Partial<Record<Tab, () => string>> = {
  more: () => t('Settings'),
  memories: () => t('Memories'),
  letters: () => t('Letters'),
  habits: () => t('Bad habit jar'),
  body: () => t('Water & poop'),
  shopping: () => t('Shopping list'),
  wishes: () => t('Wishlist'),
  makeup: () => t('Kiss & make up'),
  moments: () => t('Moments'),
  bucket: () => t('Bucket list'),
  chores: () => t('Chores'),
  sleep: () => t('Sleep'),
  search: () => t('Search'),
  album: () => t('Our album'),
  trips: () => t('Trips'),
  recap: () => t('Monthly recap'),
  match: () => t('Date match'),
  questions: () => t('Daily questions'),
  draw: () => t('Draw together'),
  badges: () => t('Streaks & badges'),
  avatar: () => t('Our avatars'),
}

const TAB_KEY = 'twogether.tab'
const ALL: Tab[] = ['us', 'chat', 'plan', 'money', 'food', 'pets', 'more', 'memories', 'letters', 'habits', 'body', 'shopping', 'wishes', 'makeup', 'moments', 'bucket', 'chores', 'sleep', 'search', 'album', 'trips', 'recap', 'match', 'questions', 'draw', 'badges', 'avatar']

function savedTab(): Tab {
  try {
    const saved = localStorage.getItem(TAB_KEY)
    if (ALL.includes(saved as Tab)) return saved as Tab
  } catch {
    // storage unavailable: start on Us
  }
  return 'us'
}

export function Shell({ space }: { space: Space }) {
  const [tab, setTabNow] = useState<Tab>(savedTab)

  /** Switch screens with a slide: forwards to tabs on the right and to pages, backwards otherwise. */
  function setTab(next: Tab) {
    if (next === tab) return
    haptic(8)
    const forward = ALL.indexOf(next) > ALL.indexOf(tab)
    document.documentElement.dataset.nav = forward ? 'forward' : 'back'
    const doc = document as Document & { startViewTransition?: (update: () => void) => unknown }
    if (doc.startViewTransition && !reducedMotion()) {
      doc.startViewTransition(() => flushSync(() => setTabNow(next)))
    } else {
      setTabNow(next)
    }
  }
  const live = useLiveStatus()
  useSyncTimeZone(space.me)
  const chat = useItems<ChatData>('chat', 100)
  const unread = tab === 'chat' ? 0 : unreadCount(chat.data, space.me)
  const chatStatus = useItems<ChatStatusData>('chat_status')

  // The home screen icon shows how many chats are waiting (cleared once I've read them).
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
    if (!chat.data) return
    ;(unread > 0 ? nav.setAppBadge?.(unread) : nav.clearAppBadge?.())?.catch(() => {})
  }, [unread, chat.data])

  // My phone has the partner's messages: tell them (✓✓ delivered), even before I open the chat.
  const latestFromPartner = chat.data?.find((m) => m.owner !== space.me)
  useEffect(() => {
    if (latestFromPartner && chatStatus.data) {
      markChat(statusOf(chatStatus.data, space.me), latestFromPartner.createdAt, false).catch(() => {})
    }
  }, [latestFromPartner?.id, chatStatus.data, space.me])
  const isPage = tab in PAGE_TITLES

  useEffect(() => {
    // Each tab opens at its top, except chat, which opens at the newest message.
    if (tab !== 'chat') scrollToTop()
    try {
      localStorage.setItem(TAB_KEY, tab)
    } catch {
      // not important
    }
  }, [tab])

  const partnerName = space.members.find((m) => m.id !== space.me)?.displayName
  // Short and sweet on Us: "Me ❤️ Sam" (just the first name), so it never runs off the top bar.
  const partnerFirst = partnerName ?? ''
  const usTitle = partnerFirst ? (
    <>
      {t('Me')} <span className="title-heart" aria-label={t('and')}>❤️</span> {partnerFirst}
    </>
  ) : (
    t('Me')
  )
  const title =
    tab === 'us' ? usTitle : tab === 'chat' && partnerName ? partnerName : (PAGE_TITLES[tab]?.() ?? TABS.find((x) => x.id === tab)!.label())

  return (
    <div className={tab === 'chat' ? 'app chat-mode' : 'app'}>
      <header className="topbar">
        {isPage && (
          <button className="icon-button back" onClick={() => setTab('us')} aria-label={t('Back')}>
            ‹
          </button>
        )}
        <div className="title-block">
          <h1>{title}</h1>
          {tab === 'chat' && <ChatPresence space={space} />}
        </div>
        <span className={`live live-${live}`} title={t('Live updates from your partner')}>
          {live === 'live' ? t('Live') : live === 'connecting' ? t('Connecting') : t('Offline')}
        </span>
        <NotificationBell space={space} goTo={setTab} />
        {tab !== 'search' && (
          <button className="icon-button search-button" onClick={() => setTab('search')} aria-label={t('Search')}>
            🔍
          </button>
        )}
        {/* On a phone only on Us (less clutter); on a wide screen like an iPad, everywhere. */}
        {tab !== 'more' && (
          <button className={tab === 'us' ? 'icon-button gear' : 'icon-button gear wide-only'} onClick={() => setTab('more')} aria-label={t('Settings')}>
            <GearIcon />
          </button>
        )}
      </header>

      {live !== 'live' && <div className="sync-bar" role="status" aria-label={t('Refreshing…')} />}
      <PullToRefresh />
      <main className="content">
        <LeaveBanner space={space} onTalk={() => setTab('makeup')} />
        {tab === 'us' && <UsScreen space={space} goTo={setTab} />}
        {tab === 'chat' && <ChatScreen space={space} messages={chat.data} onSent={chat.reload} />}
        {tab === 'plan' && <PlanScreen space={space} />}
        {tab === 'money' && <MoneyScreen space={space} />}
        {tab === 'food' && <FoodScreen space={space} />}
        {tab === 'pets' && <PetsScreen space={space} />}
        {tab === 'more' && <MoreScreen space={space} />}
        {tab === 'memories' && <MemoriesScreen />}
        {tab === 'letters' && <LettersScreen space={space} />}
        {tab === 'habits' && <HabitsScreen space={space} />}
        {tab === 'body' && <BodyScreen space={space} />}
        {tab === 'shopping' && <ShoppingScreen space={space} />}
        {tab === 'wishes' && <WishesScreen space={space} />}
        {tab === 'moments' && <MomentsScreen space={space} />}
        {tab === 'makeup' && <MakeupScreen space={space} />}
        {tab === 'bucket' && <BucketScreen goTo={setTab} />}
        {tab === 'chores' && <ChoresScreen space={space} />}
        {tab === 'sleep' && <SleepScreen space={space} />}
        {tab === 'search' && <SearchScreen goTo={setTab} />}
        {tab === 'album' && <AlbumScreen />}
        {tab === 'trips' && <TripsScreen space={space} />}
        {tab === 'recap' && <MonthRecapScreen space={space} goTo={setTab} />}
        {tab === 'match' && <MatchScreen space={space} />}
        {tab === 'questions' && <QuestionsScreen space={space} />}
        {tab === 'draw' && <DrawTogether space={space} goTo={setTab} />}
        {tab === 'badges' && <BadgesScreen space={space} />}
        {tab === 'avatar' && <AvatarScreen space={space} goTo={setTab} />}
      </main>

      <MoodBurst space={space} />
      <TouchOverlay space={space} />
      <InAppBanner space={space} tab={tab} goTo={setTab} />
      <PermissionBanner />
      <FloatingPets space={space} />

      <nav className="tabbar" aria-label={t('Sections')}>
        <span
          className="tab-indicator"
          aria-hidden
          style={{ ['--i' as string]: Math.max(0, TABS.findIndex((x) => x.id === tab)), opacity: TABS.some((x) => x.id === tab) ? 1 : 0 }}
        />
        {TABS.map((x) => (
          <button key={x.id} aria-current={tab === x.id ? 'page' : undefined} onClick={() => setTab(x.id)}>
            <span className="tab-icon">
              {x.icon}
              {x.id === 'chat' && unread > 0 && <span className="badge">{unread > 9 ? '9+' : unread}</span>}
            </span>
            <span>{x.label()}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
