import { useShareLocation } from '../lib/location'
import { scrollToTop } from '../lib/scroll'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Skeleton } from '../components/Skeleton'
import { flushSync } from 'react-dom'
import { haptic, reducedMotion } from '../lib/motion'
import { ChatIcon, FoodIcon, GearIcon, HeartIcon, MoneyIcon, PlanIcon } from '../components/Icons'
import { useItems, useLiveStatus } from '../lib/hooks'
import { useSyncTimeZone } from '../lib/prefs'
import { PullToRefresh } from '../components/PullToRefresh'
import { t } from '../lib/i18n'
import type { Space } from '../lib/types'
import { InAppNotice } from '../components/InAppNotice'
import { WakeUpPopup } from './sleep/WakeUpPopup'
import { ChatFace, ChatPresence, ChatScreen, unreadCount, type ChatData } from './chat/ChatScreen'
import { markChat, statusOf, type ChatStatusData } from './chat/chatStatus'
import { dueTodayCount, type TodoData } from './plan/todoLogic'
import { todayISO } from '../lib/dates'
import { LeaveBanner } from './more/LeaveBanner'
import { InAppBanner } from '../components/InAppBanner'
import { PermissionBanner } from '../components/PermissionBanner'
import { PendingPill } from '../components/PendingPill'
import { Toaster } from '../components/Toaster'
import { AskResultPopup } from './asks/AskResultPopup'
import { AskIncomingPopup } from './asks/AskIncomingPopup'
import { LetterPopup } from './letters/LetterPopup'
import { FloatingPets } from './pets/FloatingPet'
import { TouchOverlay } from './touch/LiveTouch'
import { NotificationBell } from './inbox/NotificationBell'
import { MoodBurst } from './us/MoodBurst'
import { UsScreen } from './us/UsScreen'

/** Screens load when first opened (and in the background once the app is idle), so the app starts faster. */
const screens = {
  BodyScreen: () => import('./body/BodyScreen').then((m) => ({ default: m.BodyScreen })),
  PeriodScreen: () => import('./body/PeriodCard').then((m) => ({ default: m.PeriodScreen })),
  ReportScreen: () => import('./report/ReportScreen').then((m) => ({ default: m.ReportScreen })),
  FoodScreen: () => import('./food/FoodScreen').then((m) => ({ default: m.FoodScreen })),
  HabitsScreen: () => import('./habits/HabitsScreen').then((m) => ({ default: m.HabitsScreen })),
  LettersScreen: () => import('./letters/LettersScreen').then((m) => ({ default: m.LettersScreen })),
  MemoriesScreen: () => import('./memories/MemoriesScreen').then((m) => ({ default: m.MemoriesScreen })),
  MoneyScreen: () => import('./money/MoneyScreen').then((m) => ({ default: m.MoneyScreen })),
  MoreScreen: () => import('./more/MoreScreen').then((m) => ({ default: m.MoreScreen })),
  PetsScreen: () => import('./pets/PetsScreen').then((m) => ({ default: m.PetsScreen })),
  ShoppingScreen: () => import('./shopping/ShoppingScreen').then((m) => ({ default: m.ShoppingScreen })),
  WishesScreen: () => import('./wishes/WishesScreen').then((m) => ({ default: m.WishesScreen })),
  MakeupScreen: () => import('./makeup/MakeupScreen').then((m) => ({ default: m.MakeupScreen })),
  BucketScreen: () => import('./bucket/BucketScreen').then((m) => ({ default: m.BucketScreen })),
  AsksScreen: () => import('./asks/AsksScreen').then((m) => ({ default: m.AsksScreen })),
  ChoresScreen: () => import('./chores/ChoresScreen').then((m) => ({ default: m.ChoresScreen })),
  SleepScreen: () => import('./sleep/SleepScreen').then((m) => ({ default: m.SleepScreen })),
  SearchScreen: () => import('./search/SearchScreen').then((m) => ({ default: m.SearchScreen })),
  AlbumScreen: () => import('./album/AlbumScreen').then((m) => ({ default: m.AlbumScreen })),
  TripsScreen: () => import('./trips/TripsScreen').then((m) => ({ default: m.TripsScreen })),
  NotesScreen: () => import('./notes/NotesScreen').then((m) => ({ default: m.NotesScreen })),
  MonthRecapScreen: () => import('./recap/MonthRecapScreen').then((m) => ({ default: m.MonthRecapScreen })),
  MatchScreen: () => import('./match/MatchScreen').then((m) => ({ default: m.MatchScreen })),
  QuestionsScreen: () => import('./question/QuestionCard').then((m) => ({ default: m.QuestionsScreen })),
  DrawTogether: () => import('./draw/DrawTogether').then((m) => ({ default: m.DrawTogether })),
  BadgesScreen: () => import('./badges/BadgesScreen').then((m) => ({ default: m.BadgesScreen })),
  AvatarScreen: () => import('./avatar/AvatarScreen').then((m) => ({ default: m.AvatarScreen })),
  MomentsScreen: () => import('./moments/MomentsScreen').then((m) => ({ default: m.MomentsScreen })),
  PlanScreen: () => import('./plan/PlanScreen').then((m) => ({ default: m.PlanScreen })),
}
const BodyScreen = lazy(screens.BodyScreen)
const PeriodScreen = lazy(screens.PeriodScreen)
const ReportScreen = lazy(screens.ReportScreen)
const NotesScreen = lazy(screens.NotesScreen)
const FoodScreen = lazy(screens.FoodScreen)
const HabitsScreen = lazy(screens.HabitsScreen)
const LettersScreen = lazy(screens.LettersScreen)
const MemoriesScreen = lazy(screens.MemoriesScreen)
const MoneyScreen = lazy(screens.MoneyScreen)
const MoreScreen = lazy(screens.MoreScreen)
const PetsScreen = lazy(screens.PetsScreen)
const ShoppingScreen = lazy(screens.ShoppingScreen)
const WishesScreen = lazy(screens.WishesScreen)
const MakeupScreen = lazy(screens.MakeupScreen)
const BucketScreen = lazy(screens.BucketScreen)
const AsksScreen = lazy(screens.AsksScreen)
const ChoresScreen = lazy(screens.ChoresScreen)
const SleepScreen = lazy(screens.SleepScreen)
const SearchScreen = lazy(screens.SearchScreen)
const AlbumScreen = lazy(screens.AlbumScreen)
const TripsScreen = lazy(screens.TripsScreen)
const MonthRecapScreen = lazy(screens.MonthRecapScreen)
const MatchScreen = lazy(screens.MatchScreen)
const QuestionsScreen = lazy(screens.QuestionsScreen)
const DrawTogether = lazy(screens.DrawTogether)
const BadgesScreen = lazy(screens.BadgesScreen)
const AvatarScreen = lazy(screens.AvatarScreen)
const MomentsScreen = lazy(screens.MomentsScreen)
const PlanScreen = lazy(screens.PlanScreen)

function preloadScreens() {
  const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 2000))
  idle(() => Object.values(screens).forEach((load) => load().catch(() => {})))
}

/** Tabs in the bottom bar, plus pages opened from them (settings, memories, letters). */
export type Tab = 'us' | 'chat' | 'plan' | 'money' | 'food' | 'pets' | 'more' | 'memories' | 'letters' | 'habits' | 'body' | 'shopping' | 'wishes' | 'makeup' | 'moments' | 'bucket' | 'chores' | 'sleep' | 'search' | 'album' | 'trips' | 'recap' | 'match' | 'questions' | 'draw' | 'badges' | 'avatar' | 'asks' | 'period' | 'report' | 'notes'

const TABS: { id: Tab; label: () => string; icon: ReactNode }[] = [
  { id: 'us', label: () => t('Us'), icon: <HeartIcon /> },
  { id: 'plan', label: () => t('Plan'), icon: <PlanIcon /> },
  { id: 'chat', label: () => t('Chat'), icon: <ChatIcon /> },
  { id: 'food', label: () => t('Food'), icon: <FoodIcon /> },
  { id: 'money', label: () => t('Money'), icon: <MoneyIcon /> },
]

const PAGE_TITLES: Partial<Record<Tab, () => string>> = {
  more: () => t('Settings'),
  pets: () => t('Pets'),
  period: () => t('Period'),
  report: () => t('Day report'),
  notes: () => t('Notes'),
  memories: () => t('Memories'),
  letters: () => t('Letters'),
  habits: () => t('Bad habit jar'),
  body: () => t('Water & poop'),
  shopping: () => t('Shopping list'),
  wishes: () => t('Wishlist'),
  makeup: () => t('Kiss & make up'),
  moments: () => t('Moments'),
  bucket: () => t('Bucket list'),
  asks: () => t('Can I?'),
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
const ALL: Tab[] = ['us', 'chat', 'plan', 'money', 'food', 'pets', 'more', 'memories', 'letters', 'habits', 'body', 'shopping', 'wishes', 'makeup', 'moments', 'bucket', 'chores', 'sleep', 'search', 'album', 'trips', 'recap', 'match', 'questions', 'draw', 'badges', 'avatar', 'asks', 'period', 'report', 'notes']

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
  useEffect(preloadScreens, [])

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
  useShareLocation(space.me)
  const chat = useItems<ChatData>('chat', 100)
  const unread = tab === 'chat' ? 0 : unreadCount(chat.data, space.me)
  // To-dos due today (mine or ours, not done yet): a number on the Plan tab, like unread chats.
  const todos = useItems<TodoData>('todo')
  const dueToday = dueTodayCount(todos.data, space.me, todayISO())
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
        {tab === 'chat' && <ChatFace space={space} />}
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
        <Suspense fallback={<Skeleton rows={4} card />}>
        {tab === 'us' && <UsScreen space={space} goTo={setTab} />}
        {tab === 'chat' && <ChatScreen space={space} messages={chat.data} onSent={chat.reload} goTo={setTab} />}
        {tab === 'notes' && <NotesScreen space={space} goTo={setTab} />}
        {tab === 'plan' && <PlanScreen space={space} />}
        {tab === 'money' && <MoneyScreen space={space} />}
        {tab === 'food' && <FoodScreen space={space} />}
        {tab === 'pets' && <PetsScreen space={space} />}
        {tab === 'more' && <MoreScreen space={space} />}
        {tab === 'memories' && <MemoriesScreen />}
        {tab === 'letters' && <LettersScreen space={space} />}
        {tab === 'habits' && <HabitsScreen space={space} />}
        {tab === 'body' && <BodyScreen space={space} />}
        {tab === 'period' && <PeriodScreen space={space} />}
        {tab === 'report' && <ReportScreen space={space} goTo={setTab} />}
        {tab === 'shopping' && <ShoppingScreen space={space} />}
        {tab === 'wishes' && <WishesScreen space={space} />}
        {tab === 'moments' && <MomentsScreen space={space} />}
        {tab === 'makeup' && <MakeupScreen space={space} />}
        {tab === 'bucket' && <BucketScreen goTo={setTab} />}
        {tab === 'asks' && <AsksScreen space={space} />}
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
        </Suspense>
      </main>

      <MoodBurst space={space} />
      <TouchOverlay space={space} />
      <InAppBanner space={space} tab={tab} goTo={setTab} />
      <PermissionBanner />
      <PendingPill />
      <Toaster />
      <AskResultPopup space={space} goTo={setTab} />
      <AskIncomingPopup space={space} goTo={setTab} />
      <WakeUpPopup space={space} />
      <LetterPopup space={space} goTo={setTab} />
      <InAppNotice tab={tab} goTo={setTab} />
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
              {x.id === 'plan' && dueToday > 0 && <span className="badge" aria-label={t('{n} due today', { n: dueToday })}>{dueToday > 9 ? '9+' : dueToday}</span>}
            </span>
            <span>{x.label()}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
