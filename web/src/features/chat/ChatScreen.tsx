import { actionOf, avatarOf, type AvatarData } from '../avatar/avatarLogic'
import { AvatarScene } from '../avatar/AvatarScene'
import { Avatar as AvatarFigure } from '../avatar/Avatar'
import { describeEvent, logChatEvent, type ChatEventData } from './chatEvents'
import { nearBottom, onAnyScroll, scroller, scrollToBottom } from '../../lib/scroll'
import { StatusLine, useNowTick, useStatuses } from '../status/StatusCard'
import { createPortal } from 'react-dom'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { haptic, popReaction } from '../../lib/motion'
import { playSound } from '../../lib/sound'
import { PHOTO_CACHE } from '../../lib/cache'
import { usePhotoPicker } from '../../components/PhotoPicker'
import { PhotoViewer } from '../../components/PhotoViewer'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { formatDate, timeAgo, timeKey, todayISO, formatDayTime } from '../../lib/dates'
import { useItems, useLiveStatus, usePresence } from '../../lib/hooks'
import { appLocale, t } from '../../lib/i18n'
import { sendTyping } from '../../lib/live'
import { usePhotoUrl } from '../../lib/photos'
import { RATING_LABELS, RATINGS, SLOTS } from '../meals/mealLogic'
import { canRecord, formatSeconds, useRecorder } from '../../lib/recorder'
import { startTranscribing } from '../../lib/transcribe'
import { showToast } from '../../lib/toast'
import { ChatMediaSheet } from './ChatMedia'
import type { MemoryData } from '../memories/MemoriesScreen'
import type { ShoppingData } from '../shopping/ShoppingScreen'
import type { TodoData } from '../plan/todoLogic'
import type { Item, Space } from '../../lib/types'
import { discardOne, isFromHere, keyFor, onOutboxSent, retryOne, sendChat, settleCids, settleSent, useNetworkOnline, useOutbox, wasSentFromHere, type Outgoing } from '../../lib/outbox'
import { bubbleColor, ChatThemeSheet, ChatWallpaper, DEFAULT_CHAT_THEME, type ChatThemeData } from './ChatTheme'
import { markChat, statusOf, tickFor, type ChatStatusData, type Tick } from './chatStatus'
import { DoodleSheet } from './DoodleSheet'
import { Sticker, StickerPanel } from './StickerPanel'
import { rememberSticker } from './stickers'
import { SwipeToReply } from './SwipeToReply'
import { MomentViewer } from '../moments/MomentViewer'
import { BACKGROUNDS, seenUpTo, type MomentData, type MomentSeenData } from '../moments/momentsLogic'
import { VoiceNote } from './VoiceNote'
import type { ShareData } from '../../lib/shareChat'
import type { Tab } from '../Shell'

export interface ChatData {
  text?: string
  photoId?: string
  /** Words on the photo (typed before sending, like a moment). */
  caption?: string
  /** See stickers.ts: 'e:🥰', 'w:Miss you 🥺' or 'p:<photoId>'. */
  sticker?: string
  /** A voice message (stored like a photo) and its length in seconds. */
  audioId?: string
  seconds?: number
  /** A drawing (photoId holds the picture). */
  doodle?: boolean
  /** Written by the old @ai helper (removed); its past messages still show as the AI's. */
  bot?: boolean
  pinned?: boolean
  /** Sent with the 🔔 on a to-do or the water reminder: shows as a reminder banner. */
  reminder?: 'todo' | 'water'
  /** Our avatars doing something together (hug, kiss…), sent from the avatar screen. */
  avatar?: { action: string }
  replyTo?: { id: string; owner: string; preview: string }
  /** What was said in a voice message, written out by the sender's phone (if turned on). */
  transcript?: string
  /** A tag from the phone that sent it, to match it with its "sending…" copy. */
  cid?: string
  /** A moment shared from Moments (shown as a little story card). */
  moment?: { id: string; photoId: string | null; text: string; bg: string; caption: string }
  /** Something shared from another screen (an event, a trip, a note…): a card that opens it. */
  share?: ShareData
  /** A meal logged in Food, shared here automatically (a little card). */
  meal?: { id: string; date: string; slot: string; text: string; who: string; place: string; photoId?: string; photoIds?: string[]; rating: number; time?: string }
  /** A voice message: when the person it was sent to first played it. */
  heardAt?: string
  /** Changed after sending (within 15 minutes). */
  edited?: boolean
  /** Taken back by the sender (within 15 minutes): shown as "Message unsent". */
  unsent?: boolean
  /** A photo that can be opened once; `viewed` once it has been (then its file is deleted). */
  viewOnce?: boolean
  viewed?: boolean
  /** member id -> emoji. Each of us can leave one reaction per message. */
  reactions?: Record<string, string>
}

export const REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🙏']

const JUMP_KEY = 'twogether.chatJump'

/**
 * To the very end of the page, so the newest message sits just above the message box.
 * (Lining the last message up with the screen's bottom edge would hide it behind the box.)
 */
function scrollToEnd(smooth = false) {
  scrollToBottom(smooth)
}

/** Search asks the chat to open at a message. */
export function requestChatJump(id: string) {
  try {
    sessionStorage.setItem(JUMP_KEY, id)
  } catch {
    // the chat just opens at the bottom
  }
}

function takeChatJump(): string | null {
  try {
    const id = sessionStorage.getItem(JUMP_KEY)
    sessionStorage.removeItem(JUMP_KEY)
    return id
  } catch {
    return null
  }
}

const READ_KEY = 'twogether.chatRead'

function lastRead(): string {
  try {
    return localStorage.getItem(READ_KEY) ?? ''
  } catch {
    return ''
  }
}

/** Partner's (and the AI's) messages newer than the last one I saw on this phone. */
export function unreadCount(messages: Item<ChatData>[] | null, me: string): number {
  if (!messages) return 0
  const seen = lastRead()
  return messages.filter((m) => (m.owner !== me || m.data.bot) && m.createdAt > seen).length
}

function clock(iso: string) {
  return new Date(iso).toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit' })
}

/** One line describing a message, for replies and the pinned bar. */
export function preview(d: ChatData): string {
  if (d.text) return d.text.length > 80 ? `${d.text.slice(0, 79)}…` : d.text
  if (d.sticker) return t('Sticker')
  if (d.audioId) return `🎤 ${t('Voice message')}`
  if (d.doodle) return `✏️ ${t('Doodle')}`
  if (d.unsent) return `🚫 ${t('Message unsent')}`
  if (d.viewOnce) return `📸 ${t('View-once photo')}`
  if (d.photoId) return `📷 ${d.caption || t('Photo')}`
  if (d.moment) return `📸 ${t('Shared a moment')}`
  if (d.share) return `${d.share.emoji} ${d.share.title}`
  if (d.meal) return `${SLOTS.find((x) => x.id === d.meal!.slot)?.emoji ?? '🍽️'} ${d.meal.text}`
  if (d.avatar) return `${actionOf(d.avatar.action).emoji} ${t(actionOf(d.avatar.action).label)}`
  return ''
}

/** "online" / "typing…" under the partner's name at the top of the chat. */
/** My partner's avatar face at the top of the chat (like on Us), with the green dot when they're online. */
export function ChatFace({ space }: { space: Space }) {
  const partner = space.members.find((m) => m.id !== space.me)
  const avatars = useItems<AvatarData>('avatar')
  const { online } = usePresence(partner?.id)
  if (!partner) return null
  const index = Math.max(0, space.members.findIndex((m) => m.id === partner.id))
  return (
    <span className="chat-face" aria-hidden>
      <span className="chat-face-img">
        <AvatarFigure data={avatarOf(avatars.data, partner.id, index, partner.gender)} full={false} />
      </span>
      {online && <span className="chat-face-dot" />}
    </span>
  )
}

export function ChatPresence({ space }: { space: Space }) {
  const partner = space.members.find((m) => m.id !== space.me)
  const { online, typing, lastActive } = usePresence(partner?.id)
  const statuses = useStatuses()
  const now = useNowTick()
  const busy = partner ? statuses.statusOf(partner.id, now) : null
  if (!partner) return null
  if (busy && !typing) {
    return (
      <span className="presence busy">
        <StatusLine status={busy} />
      </span>
    )
  }
  const away = lastActive ? t('active {when}', { when: timeAgo(lastActive, new Date(now)) }) : t('offline')
  return <span className={typing || online ? 'presence on' : 'presence'}>{typing ? t('typing…') : online ? t('online') : away}</span>
}

/** Above the message box while my partner is busy: a gentle "they'll reply later". */
function PartnerBusyHint({ space }: { space: Space }) {
  const partner = space.members.find((m) => m.id !== space.me)
  const statuses = useStatuses()
  const now = useNowTick()
  const busy = partner ? statuses.statusOf(partner.id, now) : null
  if (!partner || !busy) return null
  return (
    <p className="busy-hint small">
      🤫 {t('{name} is busy', { name: partner.displayName })}: <StatusLine status={busy} />
    </p>
  )
}

export function ChatScreen(props: { space: Space; messages: Item<ChatData>[] | null; onSent: () => void; goTo?: (tab: Tab) => void }) {
  const { space } = props
  const [text, setText] = useState('')
  const [viewing, setViewing] = useState<number | null>(null)
  const [panel, setPanel] = useState<'stickers' | null>(null)
  const [doodling, setDoodling] = useState(false)
  const [themeOpen, setThemeOpen] = useState(false)
  const [acting, setActing] = useState<Item<ChatData> | null>(null)
  const [mediaOpen, setMediaOpen] = useState(false)
  /** Reactions I just tapped, shown until the chat list from the server has them. */
  const [myReactions, setMyReactions] = useState<Record<string, Record<string, string>>>({})
  const [savedNote, setSavedNote] = useState<string | null>(null)
  /** Turn a message into a to-do, a shopping item or a memory. */
  async function saveAs(m: Item<ChatData>, as: 'todo' | 'shopping' | 'memory') {
    const text = (m.data.text ?? m.data.transcript ?? '').trim()
    const ok =
      as === 'todo'
        ? await run(() => api.addItem<TodoData>('todo', { text: text.slice(0, 200), done: false, assignee: 'both' }))
        : as === 'shopping'
          ? await run(() => api.addItem<ShoppingData>('shopping', { text: text.slice(0, 80), done: false }))
          : await run(() =>
              api.addItem<MemoryData>('memory', {
                title: (text || t('From our chat')).slice(0, 60),
                date: todayISO(new Date(m.createdAt)),
                place: '',
                note: text.length > 60 ? text : '',
                photoIds: m.data.photoId && !m.data.viewOnce ? [m.data.photoId] : [],
              }),
            )
    if (ok) {
      setSavedNote(as === 'todo' ? t('Added to our to-dos ✓') : as === 'shopping' ? t('Added to the shopping list ✓') : t('Saved as a memory ✓'))
      setTimeout(() => setSavedNote(null), 2200)
    }
  }
  const [replyTo, setReplyTo] = useState<Item<ChatData> | null>(null)
  const [pinIndex, setPinIndex] = useState(0)
  const [flash, setFlash] = useState<string | null>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const { busy, error, run } = useSubmit()
  const { covered: keyboard, top: keyboardTop } = useKeyboard()
  const recorder = useRecorder()
  const statuses = useItems<ChatStatusData>('chat_status')
  const themes = useItems<ChatThemeData>('chat_theme')
  const themeItem = themes.data?.[0] ?? null
  const theme = themeItem?.data ?? DEFAULT_CHAT_THEME
  const partner = space.members.find((m) => m.id !== space.me)
  const outbox = useOutbox()
  const networkOnline = useNetworkOnline()
  const onSent = props.onSent
  useEffect(() => onOutboxSent(onSent), [onSent])

  // The server sends newest first; a chat reads oldest first. Messages I just sent stay on screen
  // (from the outbox) until the list from the server has them, so nothing blinks or jumps.
  // Only the newest messages come with the app; older pages are fetched as you scroll up and kept
  // here. Messages pushed out of the newest list by new ones are kept too, so nothing goes missing.
  const kept = useRef(new Map<string, Item<ChatData>>())
  const [keptVersion, setKeptVersion] = useState(0)
  const [moreOnServer, setMoreOnServer] = useState(true)
  const window_ = props.messages ?? []
  const windowOldest = window_.length ? window_[window_.length - 1] : null
  const earlier = useMemo(() => {
    if (!windowOldest) return []
    const inWindow = new Set(window_.map((m) => m.id))
    return [...kept.current.values()]
      .filter((m) => {
        const a = timeKey(m.createdAt)
        const b = timeKey(windowOldest.createdAt)
        return !inWindow.has(m.id) && (a < b || (a === b && m.id < windowOldest.id))
      })
      .sort((x, y) => {
        const a = timeKey(x.createdAt)
        const b = timeKey(y.createdAt)
        return a === b ? (x.id < y.id ? 1 : -1) : a < b ? 1 : -1
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [window_, keptVersion])
  useEffect(() => {
    for (const m of window_) kept.current.set(m.id, m)
  }, [window_])
  const serverList = [...window_, ...earlier].reverse()
  const serverIds = new Set(serverList.map((m) => m.id))
  const serverCids = new Set(serverList.map((m) => m.data.cid).filter(Boolean) as string[])
  const justSent = outbox
    .filter((o) => o.state === 'sent' && o.item && !serverIds.has(o.item.id) && !serverCids.has(o.key))
    .map((o) => o.item as unknown as Item<ChatData>)
  const merged = justSent.length ? [...serverList, ...justSent] : serverList
  const list = Object.keys(myReactions).length
    ? merged.map((m) => (myReactions[m.id] && !sameReactions(myReactions[m.id], m.data.reactions) ? { ...m, data: { ...m.data, reactions: myReactions[m.id] } } : m))
    : merged
  // Already in the list from the server (it can arrive before the reply to our send): don't show it twice.
  const waiting = outbox.filter((o) => o.state !== 'sent' && !serverCids.has(o.key))
  useEffect(() => {
    if (!props.messages) return
    settleSent(props.messages.map((m) => m.id))
    settleCids(props.messages.map((m) => m.data.cid).filter(Boolean) as string[])
    // The server has caught up with reactions I tapped: stop overriding them.
    setMyReactions((all) => {
      const done = props.messages!.filter((m) => all[m.id] && sameReactions(all[m.id], m.data.reactions)).map((m) => m.id)
      if (!done.length) return all
      const next = { ...all }
      for (const id of done) delete next[id]
      return next
    })
  }, [props.messages])
  // Changes to the chat (wallpaper, pins…), shown between the messages at the time they happened.
  const events = useItems<ChatEventData>('chat_event', 100)
  const oldest = list[0]?.createdAt ?? ''
  const shownEvents = [...(events.data ?? [])].filter((e) => timeKey(e.createdAt) >= timeKey(oldest)).sort((a, b) => timeKey(a.createdAt).localeCompare(timeKey(b.createdAt)))
  const newest = list.at(-1)
  const photoIds = list.filter((m) => m.data.photoId && !m.data.viewOnce && !m.data.unsent).map((m) => m.data.photoId!)
  const pinned = list.filter((m) => m.data.pinned)
  const shownPin = pinned[Math.min(pinIndex, pinned.length - 1)]
  const closeViewer = useCallback(() => setViewing(null), [])
  const closeDoodle = useCallback(() => setDoodling(false), [])
  const closeTheme = useCallback(() => setThemeOpen(false), [])
  const closeActions = useCallback(() => setActing(null), [])
  // Photos: look first and add words on them (like a moment), then send.
  const [reviewing, setReviewing] = useState<File[] | null>(null)
  const captionRef = useRef('')
  const photos = usePhotoPicker(
    async (ids) => {
      const caption = captionRef.current.trim()
      for (const [i, photoId] of ids.entries()) await api.addItem<ChatData>('chat', i === 0 && caption ? { photoId, caption } : { photoId })
      captionRef.current = ''
      props.onSent()
    },
    { review: (files) => setReviewing(files) },
  )
  const viewOncePicker = usePhotoPicker(async (ids) => {
    if (ids[0]) await api.addItem<ChatData>('chat', { photoId: ids[0], viewOnce: true, viewed: false })
    props.onSent()
  }, { multiple: false })
  const [photoMenu, setPhotoMenu] = useState(false)
  const [editingMsg, setEditingMsg] = useState<Item<ChatData> | null>(null)
  const [onceOpen, setOnceOpen] = useState<Item<ChatData> | null>(null)
  const myStatus = statusOf(statuses.data, space.me)
  const partnerStatus = statusOf(statuses.data, partner?.id)
  const latestFromPartner = [...list].reverse().find((m) => m.owner !== space.me)

  // While the chat is open everything is read: on this phone, and for the partner's blue ticks.
  useEffect(() => {
    if (!newest) return
    try {
      localStorage.setItem(READ_KEY, newest.createdAt)
    } catch {
      // not important
    }
    if (latestFromPartner && statuses.data) {
      markChat(myStatus, latestFromPartner.createdAt, true).then((changed) => changed && statuses.reload()).catch(() => {})
    }
  }, [newest, latestFromPartner, statuses, myStatus])

  // While the live connection is down (shaky signal), look for new messages every 5 seconds instead.
  const liveStatus = useLiveStatus()
  useEffect(() => {
    if (liveStatus === 'live') return
    const id = setInterval(() => document.visibilityState === 'visible' && onSent(), 5000)
    return () => clearInterval(id)
  }, [liveStatus, onSent])

  // Am I reading older messages (scrolled up)? Then new ones don't pull me down: a ↓ button
  // shows how many arrived, and takes me to the latest.
  const atBottom = useRef(true)
  const [awaySince, setAwaySince] = useState<string | null>(null)
  const newestAt = useRef('')
  newestAt.current = newest?.createdAt ?? ''
  useEffect(
    () =>
      onAnyScroll(() => {
        const bottomNow = nearBottom(160)
        if (bottomNow === atBottom.current) return
        atBottom.current = bottomNow
        setAwaySince(bottomNow ? null : newestAt.current)
      }),
    [],
  )
  const newWhileAway = awaySince === null ? 0 : list.filter((m) => m.owner !== space.me && m.createdAt > awaySince).length

  // Messages that just came in (not mine, not on first open): they slide in instead of popping up.
  const known = useRef<Set<string> | null>(null)
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set())
  useLayoutEffect(() => {
    if (!props.messages) return
    if (!known.current) {
      known.current = new Set(props.messages.map((m) => m.id))
      return
    }
    const ids = props.messages.filter((m) => !known.current!.has(m.id) && m.owner !== space.me).map((m) => m.id)
    for (const m of props.messages) known.current.add(m.id)
    if (!ids.length) return
    setFresh((had) => new Set([...had, ...ids]))
    window.setTimeout(() => setFresh((had) => new Set([...had].filter((id) => !ids.includes(id)))), 800)
  }, [props.messages, space.me])

  const lastNewest = useRef<string | undefined>(undefined)
  useLayoutEffect(() => {
    // Only the message list scrolls, and the keyboard doesn't shrink it: leave room so the newest message clears it.
    document.documentElement.style.setProperty('--kb', `${keyboard}px`)
    const arrived = !!newest && newest.id !== lastNewest.current
    // My own message that just went out was already on screen (and is being scrolled to smoothly): don't jump.
    const ownJustArrived = arrived && (wasSentFromHere(newest!.id) || isFromHere(newest!.data.cid))
    // Someone else's new message while I'm reading further up: stay where I am (the ↓ button counts it).
    const readingUp = arrived && lastNewest.current !== undefined && !atBottom.current && !ownJustArrived
    const firstLoad = lastNewest.current === undefined
    lastNewest.current = newest?.id
    // A new message glides into view; opening the chat (or the keyboard moving) jumps straight there.
    if (!ownJustArrived && !readingUp) scrollToEnd(arrived && !firstLoad)
  }, [newest?.id, keyboard, panel])
  useEffect(() => () => void document.documentElement.style.removeProperty('--kb'), [])

  // Always open at the latest message. Photos, stickers and voice notes finish loading a moment
  // later and push the bottom down, so keep following it while I'm at (or near) the bottom.
  const openedAt = useRef(Date.now())
  // Opened from search: go to that message instead of the bottom.
  const jumpTarget = useRef<string | null>(takeChatJump())
  useEffect(() => {
    const target = jumpTarget.current
    if (target) {
      const timers = [150, 500].map((ms) => setTimeout(() => jumpTo(target), ms))
      return () => timers.forEach(clearTimeout)
    }
    const toBottom = () => scrollToBottom()
    toBottom()
    const timers = [60, 250, 600].map((ms) => setTimeout(toBottom, ms))
    const onLoad = (e: Event) => {
      // The newest message's photo grew once it loaded: stay at the bottom if we were there.
      const newest = [...document.querySelectorAll('.bubble')].at(-1)
      const newestGrew = atBottom.current && e.target instanceof Node && !!newest?.contains(e.target)
      if (Date.now() - openedAt.current < 2500 || nearBottom(160) || newestGrew) toBottom()
    }
    document.addEventListener('load', onLoad, true) // images load without bubbling, so listen while capturing
    return () => {
      timers.forEach(clearTimeout)
      document.removeEventListener('load', onLoad, true)
    }
  }, [])
  useEffect(() => {
    if (props.messages) scrollToEnd()
  }, [props.messages === null])

  function startReply(m: Item<ChatData>) {
    setReplyTo(m)
    input.current?.focus()
  }

  function reply(): ChatData['replyTo'] {
    return replyTo ? { id: replyTo.id, owner: replyTo.data.bot ? 'bot' : replyTo.owner, preview: preview(replyTo.data) } : undefined
  }

  /** Shown at once; without a connection it waits in the outbox and goes out when we're back. */
  async function sendData(data: ChatData) {
    playSound('send')
    const withReply = replyTo ? { ...data, replyTo: reply() } : data
    setReplyTo(null)
    atBottom.current = true
    setAwaySince(null)
    requestAnimationFrame(() => scrollToEnd(true))
    const ok = await sendChat(withReply as Record<string, unknown>)
    if (ok) props.onSent()
    return ok
  }

  async function send(e?: FormEvent) {
    e?.preventDefault()
    const message = text.trim()
    if (!message) return
    setText('')
    await sendData({ text: message })
  }

  async function sendSticker(sticker: string) {
    rememberSticker(sticker)
    await sendData({ sticker })
  }

  const listening = useRef<{ stop: () => Promise<string> } | null>(null)
  async function toggleVoice() {
    if (!recorder.recording) {
      setPanel(null)
      if (await recorder.start()) listening.current = startTranscribing()
      return
    }
    const clip = await recorder.stop()
    const transcript = (await listening.current?.stop()) ?? ''
    listening.current = null
    if (!clip) return
    await sendVoice({ blob: clip.blob, seconds: clip.seconds, transcript, replyTo: replyTo ? reply() : undefined })
  }

  /** A voice note that didn't go out: kept here, with Try again / Discard, instead of being thrown away. */
  const [failedVoice, setFailedVoice] = useState<{ blob: Blob; seconds: number; transcript: string; replyTo?: ChatData['replyTo'] } | null>(null)
  async function sendVoice(v: { blob: Blob; seconds: number; transcript: string; replyTo?: ChatData['replyTo'] }) {
    setFailedVoice(null)
    const ok = await run(async () => {
      const audioId = await api.uploadPhoto(v.blob)
      await api.addItem<ChatData>('chat', { audioId, seconds: v.seconds, ...(v.transcript ? { transcript: v.transcript } : {}), ...(v.replyTo ? { replyTo: v.replyTo } : {}) })
    })
    if (!ok) {
      setFailedVoice(v)
      return
    }
    setReplyTo(null)
    props.onSent()
  }

  /** Tapping my current reaction again takes it away. */
  /** Shown straight away (before the server answers); if saving fails, it goes back and says so. */
  async function react(m: Item<ChatData>, emoji: string) {
    const current = myReactions[m.id] ?? m.data.reactions
    const reactions = { ...current }
    if (reactions[space.me] === emoji) delete reactions[space.me]
    else reactions[space.me] = emoji
    setMyReactions((all) => ({ ...all, [m.id]: reactions }))
    try {
      await api.updateItem(m.id, { ...m.data, reactions })
    } catch {
      setMyReactions((all) => {
        const next = { ...all }
        delete next[m.id]
        return next
      })
      setSavedNote(t('Couldn’t add the reaction. Try again.'))
      setTimeout(() => setSavedNote(null), 2500)
    }
    props.onSent()
  }

  async function togglePin(m: Item<ChatData>) {
    if (await run(() => api.updateItem<ChatData>(m.id, { ...m.data, pinned: !m.data.pinned }))) {
      const snippet = preview(m.data)
      await logChatEvent({ type: m.data.pinned ? 'unpin' : 'pin', detail: snippet.length > 40 ? `${snippet.slice(0, 39)}…` : snippet })
      events.reload()
    }
    props.onSent()
  }

  /** Take a message back: both of us see "Message unsent" instead (photos and voice are deleted). */
  async function unsend(m: Item<ChatData>) {
    const file = m.data.photoId ?? m.data.audioId
    // A photo or voice note is deleted for good, so ask first (like Delete does).
    if (file && !window.confirm(t('Unsend this? The photo or voice note is deleted for both of you.'))) return
    // Only delete the file once the message really is unsent (else it would show broken).
    if ((await run(() => api.updateItem<ChatData>(m.id, { unsent: true }))) && file) api.removePhoto(file).catch(() => {})
    props.onSent()
  }

  /** A view-once photo, opened by its receiver: afterwards it's gone for good. */
  async function closeOnce() {
    const m = onceOpen
    setOnceOpen(null)
    if (!m || m.owner === space.me) return
    try {
      await api.updateItem<ChatData>(m.id, { ...m.data, viewed: true })
    } catch {
      // Not marked as opened (no signal?): keep the photo so it isn't left broken; it can be opened again.
      showToast(t('Couldn’t mark it as opened. Please try again.'))
      return
    }
    if (m.data.photoId) {
      api.removePhoto(m.data.photoId).catch(() => {})
      // …and from this phone's photo store, so no copy stays behind.
      if ('caches' in window) caches.open(PHOTO_CACHE).then((c) => c.delete(`/api/photos/${m.data.photoId}`)).catch(() => {})
    }
    props.onSent()
  }

  async function remove(m: Item<ChatData>) {
    if (window.confirm(t('Delete this message for both of you?'))) {
      await run(() => api.removeItem(m.id))
      props.onSent()
    }
  }

  function jumpTo(id: string, tries = 0) {
    if (!document.getElementById(`msg-${id}`)) {
      // Further back than what's drawn: draw everything we have, then go there (if it's loaded at all).
      if (tries > 2) return
      setShown(Number.MAX_SAFE_INTEGER)
      requestAnimationFrame(() => requestAnimationFrame(() => jumpTo(id, tries + 1)))
      return
    }
    document.getElementById(`msg-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    setFlash(id)
    setTimeout(() => setFlash(null), 1400)
  }

  const [viewingMoment, setViewingMoment] = useState<string | null>(null)
  // Only the newest messages are drawn at first (fast to open, light to type in); older ones appear
  // as you scroll up. Each row redraws only when its own message changes.
  const timeline = mergeTimeline(list, shownEvents)
  const [shown, setShown] = useState(PAGE)
  const older = Math.max(0, timeline.length - shown)
  const visible = timeline.slice(older).map((entry, i, arr) => {
    // This phone's day (not UTC: in Malaysia that would flip at 8 am).
    const day = todayISO(new Date(entry.item.createdAt))
    const before = i > 0 ? todayISO(new Date(arr[i - 1].item.createdAt)) : older > 0 ? todayISO(new Date(timeline[older - 1].item.createdAt)) : ''
    return { entry, showDay: day !== before }
  })
  const keepAnchor = useRef<number | null>(null)
  const fetching = useRef(false)
  const [olderError, setOlderError] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const olderState = useRef({ older, moreOnServer, oldest: serverList[0] as Item<ChatData> | undefined, full: (props.messages?.length ?? 0) >= CHAT_WINDOW })
  olderState.current = { older, moreOnServer, oldest: serverList[0], full: (props.messages?.length ?? 0) >= CHAT_WINDOW }
  const showOlder = useCallback(async () => {
    const st = olderState.current
    if (st.older > 0) {
      keepAnchor.current = scroller().scrollHeight - scroller().scrollTop
      setShown((n) => n + PAGE)
      return
    }
    // Everything we have is on screen: fetch the page before the oldest one.
    if (!st.full || !st.moreOnServer || !st.oldest || fetching.current) return
    fetching.current = true
    setLoadingOlder(true)
    setOlderError(false)
    try {
      const page = await api.olderItems<ChatData>('chat', st.oldest, PAGE)
      for (const m of page) kept.current.set(m.id, m)
      if (page.length < PAGE) setMoreOnServer(false)
      keepAnchor.current = scroller().scrollHeight - scroller().scrollTop
      setKeptVersion((v) => v + 1)
      setShown((n) => n + page.length)
    } catch {
      setOlderError(true)
    } finally {
      fetching.current = false
      setLoadingOlder(false)
    }
  }, [])
  const canLoadOlder = older > 0 || (moreOnServer && (props.messages?.length ?? 0) >= CHAT_WINDOW)
  // Keep the same message under the finger after older ones are added above.
  useLayoutEffect(() => {
    if (keepAnchor.current === null) return
    const el = scroller()
    el.scrollTop = el.scrollHeight - keepAnchor.current
    keepAnchor.current = null
  }, [shown])

  // Handlers for the rows, stable across renders so unchanged rows can skip redrawing.
  const live = useRef({ startReply, setActing, setViewing, photoIds, jumpTo, setViewingMoment, setOnceOpen, me: space.me, goTo: props.goTo })
  live.current = { startReply, setActing, setViewing, photoIds, jumpTo, setViewingMoment, setOnceOpen, me: space.me, goTo: props.goTo }
  const rowActions = useMemo<RowActions>(
    () => ({
      reply: (m) => live.current.startReply(m),
      tap: (m) => live.current.setActing(m),
      openPhoto: (id) => live.current.setViewing(live.current.photoIds.indexOf(id)),
      jump: (id) => live.current.jumpTo(id),
      openMoment: (id) => live.current.setViewingMoment(id),
      openTab: (tab) => live.current.goTo?.(tab as Tab),
      openOnce: (m) => live.current.setOnceOpen(m),
      heard: (m) => {
        // My partner's voice message, played for the first time: it now shows as listened (for both of us).
        if (m.owner === live.current.me || m.data.heardAt || !m.data.audioId) return
        api.updateItem(m.id, { ...m.data, heardAt: new Date().toISOString() }).catch(() => {})
      },
    }),
    [],
  )

  // While I'm typing, the tab bar steps aside so the message box sits at the bottom (like WhatsApp).
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    document.body.classList.toggle('chat-typing', typing)
    return () => document.body.classList.remove('chat-typing')
  }, [typing])
  // My partner is typing: show the "• • •" bubble at the bottom of the chat.
  const partnerTyping = usePresence(partner?.id).typing
  useEffect(() => {
    if (partnerTyping && nearBottom(200)) {
      requestAnimationFrame(() => scrollToEnd(true))
    }
  }, [partnerTyping])
  const momentItems = useItems<MomentData>('moment', 200)
  const momentSeen = useItems<MomentSeenData>('moment_seen')
  const openMoment = momentItems.data?.find((x) => x.id === viewingMoment) ?? null
  const genderOf = useCallback((owner: string) => space.members.find((x) => x.id === owner)?.gender, [space])
  const nameOf = useCallback(
    (owner: string) => (owner === 'bot' ? 'TwoGether AI' : owner === space.me ? t('Me') : (space.members.find((x) => x.id !== space.me)?.displayName ?? '')),
    [space],
  )

  return (
    <div className="chat" style={{ ['--bubble' as string]: bubbleColor(theme) }}>
      <ChatWallpaper theme={theme} />

      <div className="chat-bar">
        {shownPin ? (
          <button
            className="pin-bar"
            onClick={() => {
              jumpTo(shownPin.id)
              setPinIndex((i) => (i + 1) % pinned.length)
            }}
          >
            <span aria-hidden>📌</span>
            <span className="pin-text">
              {pinned.length > 1 && (
                <span className="muted small">
                  {Math.min(pinIndex, pinned.length - 1) + 1}/{pinned.length} ·{' '}
                </span>
              )}
              {preview(shownPin.data)}
            </span>
          </button>
        ) : !networkOnline ? (
          <span className="chat-hint offline-hint small">📴 {t('No connection. Messages will send when you’re back online.')}</span>
        ) : (
          <span className="chat-hint muted small">{t('Tip: tap a message to react, reply or pin it')}</span>
        )}
        <button className="icon-button" onClick={() => setMediaOpen(true)} aria-label={t('Photos, links and voice')}>
          🗂️
        </button>
        <button className="icon-button" onClick={() => setThemeOpen(true)} aria-label={t('Chat theme')}>
          🎨
        </button>
      </div>

      <div className={panel ? 'chat-log with-stickers' : 'chat-log'}>
        {props.messages && list.length === 0 && (
          <div className="chat-empty">
            <p aria-hidden>💬</p>
            <p className="muted">{partner ? t('Say hi to {name}!', { name: partner.displayName }) : t('Your partner has not joined yet.')}</p>
          </div>
        )}
        {canLoadOlder && (
          <div className="chat-older">
            <button type="button" className="button small chat-older-button" onClick={showOlder} disabled={loadingOlder}>
              {loadingOlder ? t('Loading…') : olderError ? `⚠️ ${t('Couldn’t load. Tap to try again')}` : `↑ ${t('Load {n} earlier messages', { n: PAGE })}`}
            </button>
          </div>
        )}
        {!canLoadOlder && (props.messages?.length ?? 0) >= CHAT_WINDOW && <p className="chat-start muted small">{t('This is where our chat began 💕')}</p>}
        {[...visible.map(({ entry, showDay }) => {
          if (entry.kind === 'event') {
            const e = entry.item
            const look = describeEvent(e, nameOf(e.owner), e.owner === space.me)
            return (
              <div key={e.id}>
                {showDay && <p className="chat-day">{dayLabel(e.createdAt)}</p>}
                <p className="chat-event">
                  <span aria-hidden>{look.icon}</span> {look.text}
                  <span className="chat-event-time">{eventTime(e.createdAt)}</span>
                </p>
              </div>
            )
          }
          const m = entry.item
          const mine = m.owner === space.me && !m.data.bot
          return (
            <ChatRow
              key={m.data.cid ?? keyFor(m.id)}
              m={m}
              showDay={showDay}
              mine={mine}
              flash={flash === m.id}
              pop={fresh.has(m.id)}
              tick={mine ? tickFor(m.createdAt, partnerStatus) : null}
              nameOf={nameOf}
              genderOf={genderOf}
              actions={rowActions}
            />
          )
        }),
        // Still on its way: the same row it will keep once sent (same key), so it doesn't jump.
        ...waiting.map((o) => (
          <div key={o.key}>
            <div className="bubble-row mine outgoing">
              <OutgoingMessage item={o} />
            </div>
          </div>
        ))]}
        {photos.status && <p className="chat-day">{photos.status}</p>}
        {partnerTyping && (
          <div className="bubble-row typing-row" aria-label={t('{name} is typing', { name: partner?.displayName ?? '' })}>
            <div className="bubble typing-bubble" aria-hidden>
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
        <div ref={bottom} />
        {awaySince !== null && createPortal(
          <button
            type="button"
            className={newWhileAway ? 'chat-latest has-new' : 'chat-latest'}
            onClick={() => {
              // A long way up: skip most of it at once, then glide the last bit.
              const el = scroller()
              if (el.scrollHeight - el.clientHeight - el.scrollTop > 1500) el.scrollTop = el.scrollHeight - el.clientHeight - 600
              scrollToEnd(true)
            }}
            aria-label={newWhileAway ? t('{n} new messages, go to the latest', { n: newWhileAway }) : t('Go to the latest message')}
          >
            {newWhileAway > 0 ? <span aria-hidden>{newWhileAway > 99 ? '99+' : newWhileAway}</span> : <span aria-hidden>↓</span>}
          </button>,
          document.body,
        )}
      </div>

      <div
        className={keyboardTop !== null ? 'composer-wrap on-keyboard' : 'composer-wrap'}
        // With the keyboard up, sit right on its top edge (no gap); otherwise, above the tab bar.
        style={keyboardTop !== null ? { top: keyboardTop, bottom: 'auto', transform: 'translateY(-100%)' } : undefined}
      >
        <PartnerBusyHint space={space} />
        {panel === 'stickers' && keyboard === 0 && <StickerPanel onPick={sendSticker} onAvatar={partner ? (action) => { haptic(15); void sendData({ avatar: { action } }) } : undefined} busy={busy} />}
        {replyTo && (
          <div className="reply-bar">
            <div>
              <span className="small accent">{replyTo.owner === space.me && !replyTo.data.bot ? t('Replying to yourself') : t('Replying to {name}', { name: nameOf(replyTo.data.bot ? 'bot' : replyTo.owner) })}</span>
              <span className="small muted reply-snippet">{preview(replyTo.data)}</span>
            </div>
            <button className="icon-button" onClick={() => setReplyTo(null)} aria-label={t('Cancel')}>
              ×
            </button>
          </div>
        )}
        {recorder.recording ? (
          <div className="composer recording">
            <button className="icon-button" onClick={() => { void listening.current?.stop(); listening.current = null; void recorder.stop(true) }} aria-label={t('Cancel')}>
              🗑
            </button>
            <span className="rec-dot" aria-hidden />
            <span className="rec-time">{formatSeconds(recorder.seconds)}</span>
            <span className="muted small rec-hint">{t('Recording… tap send when done')}</span>
            <button className="composer-send" onClick={toggleVoice} aria-label={t('Send voice message')}>
              ↑
            </button>
          </div>
        ) : (
          <form className="composer" onSubmit={send}>
            <button type="button" className="icon-button composer-photo" onClick={() => setPhotoMenu(true)} disabled={photos.busy || viewOncePicker.busy} aria-label={t('Send photos')}>
              📷
            </button>
            {photos.element}
            {viewOncePicker.element}
            <button type="button" className="icon-button composer-photo" onClick={() => setDoodling(true)} aria-label={t('Doodle')}>
              ✏️
            </button>
            <button
              type="button"
              className={panel === 'stickers' ? 'icon-button composer-photo on' : 'icon-button composer-photo'}
              onClick={() => setPanel((p) => (p ? null : 'stickers'))}
              aria-label={t('Stickers')}
              aria-pressed={panel === 'stickers'}
            >
              😊
            </button>
            <textarea
              ref={input}
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                sendTyping()
              }}
              onFocus={() => {
                setPanel(null)
                setTyping(true)
                // Keyboard opening: keep the latest message just above the box.
                setTimeout(() => scrollToEnd(true), 320)
              }}
              onBlur={() => setTyping(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  send()
                }
              }}
              rows={1}
              maxLength={2000}
              placeholder={t('Message')}
              aria-label={t('Message')}
            />
            {text.trim() || !canRecord() ? (
              <button className="composer-send" disabled={!text.trim()} aria-label={t('Send')}>
                ↑
              </button>
            ) : (
              <button type="button" className="composer-send mic" onClick={toggleVoice} aria-label={t('Record a voice message')}>
                🎤
              </button>
            )}
          </form>
        )}
      </div>
      {failedVoice && (
        <div className="chat-failed-voice" role="alert">
          <span>🎤 {t('Your voice message didn’t send.')}</span>
          <button className="button small primary" onClick={() => sendVoice(failedVoice)} disabled={busy}>
            {t('Try again')}
          </button>
          <button className="link-button small" onClick={() => setFailedVoice(null)}>
            {t('Discard')}
          </button>
        </div>
      )}
      {(viewOncePicker.busy || viewOncePicker.error) && <p className={viewOncePicker.error ? 'error chat-error' : 'chat-day'}>{viewOncePicker.error ?? viewOncePicker.status}</p>}
      {(error || photos.error || recorder.error) && !failedVoice && (
        <p className="error chat-error">
          {recorder.error === 'denied'
            ? t('Allow the microphone for TwoGether to send voice messages.')
            : recorder.error === 'unsupported'
              ? t("This phone can't record voice messages here.")
              : error || photos.error}
        </p>
      )}

      {viewing !== null && viewing >= 0 && <PhotoViewer photoIds={photoIds} start={viewing} onClose={closeViewer} />}
      {doodling && (
        <DoodleSheet
          onClose={closeDoodle}
          onSend={async (photoId) => {
            await sendData({ photoId, doodle: true })
          }}
        />
      )}
      {reviewing && (
        <PhotoCaptionSheet
          files={reviewing}
          initial={text}
          onClose={() => setReviewing(null)}
          onSend={(caption) => {
            captionRef.current = caption
            // What was typed in the message box went with the photo (like WhatsApp).
            if (text.trim() && caption.trim()) setText('')
            const files = reviewing
            setReviewing(null)
            void photos.upload(files)
          }}
        />
      )}
      {photoMenu && (
        <Sheet title={t('Send a photo')} onClose={() => setPhotoMenu(false)}>
          <div className="action-list">
            <button className="button" onClick={() => { setPhotoMenu(false); photos.pick() }}>
              📷 {t('Photos')}
            </button>
            <button className="button" onClick={() => { setPhotoMenu(false); viewOncePicker.pick() }}>
              1️⃣ {t('View-once photo')}
            </button>
            <p className="muted small">{t('A view-once photo can be opened one time, then it disappears.')}</p>
          </div>
        </Sheet>
      )}
      {editingMsg && <EditMessageSheet item={editingMsg} onClose={() => setEditingMsg(null)} onSaved={props.onSent} />}
      {onceOpen && onceOpen.data.photoId && <PhotoViewer photoIds={[onceOpen.data.photoId]} start={0} onClose={closeOnce} noSave />}
      {openMoment && (
        <MomentViewer
          space={space}
          owner={openMoment.owner}
          moments={[openMoment]}
          start={0}
          seenItem={momentSeen.data?.find((x) => x.owner === space.me) ?? null}
          partnerSeenUpTo={partner ? seenUpTo(momentSeen.data, partner.id) : ''}
          onClose={() => setViewingMoment(null)}
          onChanged={() => {
            momentItems.reload()
            momentSeen.reload()
          }}
        />
      )}
      {savedNote && (
        <div className="undo-toast" role="status">
          <span>{savedNote}</span>
        </div>
      )}
      {mediaOpen && <ChatMediaSheet messages={props.messages ?? []} onClose={() => setMediaOpen(false)} onJump={(id) => {
        setMediaOpen(false)
        jumpTo(id)
      }} />}
      {themeOpen && <ChatThemeSheet item={themeItem} onClose={closeTheme} onSaved={themes.reload} />}
      {acting && (
        <Sheet title={t('Message')} onClose={closeActions}>
          <div className="reaction-picker" role="group" aria-label={t('React')}>
            {REACTIONS.map((e) => (
              <button
                key={e}
                className={acting.data.reactions?.[space.me] === e ? 'on' : undefined}
                aria-pressed={acting.data.reactions?.[space.me] === e}
                onClick={() => {
                  if (acting.data.reactions?.[space.me] !== e) popReaction(e, document.getElementById(`msg-${acting.id}`))
                  react(acting, e)
                  setActing(null)
                }}
              >
                {e}
              </button>
            ))}
          </div>
          <div className="action-list">
            <button
              className="button"
              onClick={() => {
                startReply(acting)
                setActing(null)
              }}
            >
              ↩️ {t('Reply')}
            </button>
            <button
              className="button"
              onClick={() => {
                togglePin(acting)
                setActing(null)
              }}
            >
              📌 {acting.data.pinned ? t('Unpin') : t('Pin')}
            </button>
            {(acting.data.text || acting.data.transcript) && !acting.data.unsent && (
              <>
                <button
                  className="button"
                  onClick={() => {
                    void saveAs(acting, 'todo')
                    setActing(null)
                  }}
                >
                  ✅ {t('Make it a to-do')}
                </button>
                <button
                  className="button"
                  onClick={() => {
                    void saveAs(acting, 'shopping')
                    setActing(null)
                  }}
                >
                  🛒 {t('Add to the shopping list')}
                </button>
              </>
            )}
            {(acting.data.text || (acting.data.photoId && !acting.data.viewOnce)) && !acting.data.unsent && (
              <button
                className="button"
                onClick={() => {
                  void saveAs(acting, 'memory')
                  setActing(null)
                }}
              >
                📸 {t('Save as a memory')}
              </button>
            )}
            {acting.data.text && (
              <button
                className="button"
                onClick={() => {
                  navigator.clipboard
                    ?.writeText(acting.data.text!)
                    .then(() => showToast(t('Copied')), () => showToast(t('Couldn’t copy it.')))
                  setActing(null)
                }}
              >
                📋 {t('Copy')}
              </button>
            )}
            {acting.owner === space.me && !acting.data.bot && !acting.data.unsent && withinUnsend(acting) && acting.data.text && (
              <button
                className="button"
                onClick={() => {
                  setEditingMsg(acting)
                  setActing(null)
                }}
              >
                ✏️ {t('Edit')}
              </button>
            )}
            {acting.owner === space.me && !acting.data.bot && !acting.data.unsent && withinUnsend(acting) && (
              <button
                className="button"
                onClick={() => {
                  unsend(acting)
                  setActing(null)
                }}
              >
                ↩️ {t('Unsend')}
              </button>
            )}
            {(acting.owner === space.me || acting.data.bot) && (
              <button
                className="button danger"
                onClick={() => {
                  remove(acting)
                  setActing(null)
                }}
              >
                🗑 {t('Delete')}
              </button>
            )}
          </div>
        </Sheet>
      )}
    </div>
  )
}

const PAGE = 40
/** How many of the newest messages the app keeps loaded (Shell's chat list). */
const CHAT_WINDOW = 100

function sameReactions(a: Record<string, string> | undefined, b: Record<string, string> | undefined) {
  const x = a ?? {}
  const y = b ?? {}
  return Object.keys(x).length === Object.keys(y).length && Object.keys(x).every((k) => x[k] === y[k])
}

interface RowActions {
  reply: (m: Item<ChatData>) => void
  tap: (m: Item<ChatData>) => void
  openPhoto: (photoId: string) => void
  jump: (id: string) => void
  openMoment: (id: string) => void
  openTab: (tab: string) => void
  openOnce: (m: Item<ChatData>) => void
  heard: (m: Item<ChatData>) => void
}

interface ChatRowProps {
  m: Item<ChatData>
  showDay: boolean
  mine: boolean
  flash: boolean
  pop: boolean
  tick: Tick | null
  nameOf: (owner: string) => string
  genderOf: (owner: string) => string | null | undefined
  actions: RowActions
}

/** One message row. Redraws only when that message (or its tick, flash…) changes, not on every keystroke. */
const ChatRow = memo(
  function ChatRow({ m, showDay, mine, flash, pop, tick, nameOf, genderOf, actions }: ChatRowProps) {
    return (
      <div id={`msg-${m.id}`}>
        {showDay && <p className="chat-day">{dayLabel(m.createdAt)}</p>}
        <div className={['bubble-row', mine && 'mine', m.data.bot && 'bot', flash && 'flash', pop && 'arrive'].filter(Boolean).join(' ')}>
          <SwipeToReply mine={mine} onReply={() => actions.reply(m)}>
            <Message
              m={m}
              pop={pop}
              tick={tick}
              nameOf={nameOf}
              genderOf={genderOf}
              onTap={() => actions.tap(m)}
              onOpenPhoto={() => actions.openPhoto(m.data.photoId!)}
              onJump={actions.jump}
              onOpenMoment={actions.openMoment}
              onOpenTab={actions.openTab}
              onOpenOnce={() => actions.openOnce(m)}
              onHeard={() => actions.heard(m)}
              mine={mine}
            />
          </SwipeToReply>
        </div>
      </div>
    )
  },
  // Lists come back as fresh objects after each reload: compare what's shown, not object identity.
  (a, b) =>
    a.m.id === b.m.id &&
    (a.m === b.m || (a.m.updatedAt === b.m.updatedAt && JSON.stringify(a.m.data) === JSON.stringify(b.m.data))) &&
    a.showDay === b.showDay &&
    a.mine === b.mine &&
    a.flash === b.flash &&
    a.pop === b.pop &&
    a.tick === b.tick &&
    a.nameOf === b.nameOf &&
    a.genderOf === b.genderOf &&
    a.actions === b.actions,
)

function Message(props: {
  m: Item<ChatData>
  pop: boolean
  tick: Tick | null
  nameOf: (owner: string) => string
  genderOf: (owner: string) => string | null | undefined
  onTap: () => void
  onOpenPhoto: () => void
  onJump: (id: string) => void
  onOpenMoment: (id: string) => void
  onOpenTab: (tab: string) => void
  onOpenOnce: () => void
  onHeard: () => void
  mine: boolean
}) {
  const d = props.m.data
  const tickLabel = props.tick === 'read' ? t('Read') : props.tick === 'delivered' ? t('Delivered') : t('Sent')
  const meta = (
    <span className="bubble-time">
      {d.pinned && '📌 '}
      {d.edited && <span className="edited">{t('edited')} · </span>}
      {clock(props.m.createdAt)}
      {props.tick && (
        <span className={`tick ${props.tick}`} aria-label={tickLabel} title={tickLabel}>
          {props.tick === 'sent' ? ' ✓' : ' ✓✓'}
        </span>
      )}
    </span>
  )
  const quote = d.replyTo && (
    <button
      className="quote"
      onClick={(e) => {
        e.stopPropagation()
        props.onJump(d.replyTo!.id)
      }}
    >
      <strong>{props.nameOf(d.replyTo.owner)}</strong>
      <span>{d.replyTo.preview}</span>
    </button>
  )

  const emojis = Object.values(d.reactions ?? {})
  const reactions = emojis.length > 0 && (
    <span className="reactions" aria-label={t('Reactions')}>
      {[...new Set(emojis)].map((e) => (
        <span key={e}>
          {e}
          {emojis.filter((x) => x === e).length > 1 && <small>2</small>}
        </span>
      ))}
    </span>
  )

  if (d.unsent) {
    return (
      <div className="bubble unsent" onClick={props.onTap}>
        <p>🚫 {props.mine ? t('You unsent a message') : t('Message unsent')}</p>
        {meta}
      </div>
    )
  }
  if (d.viewOnce) {
    const gone = d.viewed
    return (
      <div className="bubble once" onClick={props.onTap}>
        <button
          className="once-button"
          disabled={props.mine || gone}
          onClick={(e) => {
            e.stopPropagation()
            props.onOpenOnce()
          }}
        >
          <span className="once-icon" aria-hidden>
            {gone ? '✓' : '1'}
          </span>
          {gone ? t('Opened') : props.mine ? t('View-once photo · not opened yet') : t('Photo · tap to view once')}
        </button>
        {meta}
      </div>
    )
  }
  if (d.avatar) {
    return (
      <div className={reactions ? 'avatar-msg has-reactions' : 'avatar-msg'} onClick={props.onTap}>
        <AvatarMessage action={d.avatar.action} from={props.m.owner} mine={props.mine} name={props.nameOf(props.m.owner)} genderOf={props.genderOf} />
        {meta}
        {reactions}
      </div>
    )
  }
  if (d.sticker) {
    return (
      <div className={[props.pop ? 'sticker-msg pop' : 'sticker-msg', reactions && 'has-reactions'].filter(Boolean).join(' ')} onClick={props.onTap}>
        {quote}
        <Sticker code={d.sticker} size="big" />
        {meta}
        {reactions}
      </div>
    )
  }
  return (
    <div
      className={[d.photoId ? 'bubble photo' : 'bubble', d.bot && 'bot-bubble', reactions && 'has-reactions'].filter(Boolean).join(' ')}
      onClick={props.onTap}
    >
      {d.bot && <span className="bot-name">🤖 TwoGether AI</span>}
      {quote}
      {d.photoId && <ChatPhoto photoId={d.photoId} caption={d.caption} onOpen={props.onOpenPhoto} />}
      {d.moment && <MomentCard moment={d.moment} onOpen={() => props.onOpenMoment(d.moment!.id)} />}
      {d.meal && <MealCard meal={d.meal} nameOf={props.nameOf} />}
      {d.share && <ShareCard share={d.share} onOpen={() => props.onOpenTab(d.share!.tab)} />}
      {d.audioId && (
        <VoiceNote
          audioId={d.audioId}
          seconds={d.seconds}
          transcript={d.transcript}
          heard={!!d.heardAt}
          mine={props.mine}
          onPlay={props.onHeard}
        />
      )}
      {d.text && <p>{d.text}</p>}
      {meta}
      {reactions}
    </div>
  )
}

/** A message of mine still on this phone: sending, or waiting for a connection (tap to try now). */
function OutgoingMessage({ item }: { item: Outgoing }) {
  const d = item.data as ChatData
  const sending = item.state === 'sending'
  const label = sending ? t('Sending…') : item.state === 'failed' ? t('Not sent. Tap to try again') : t('Not sent yet. Will send when you’re online')
  return (
    <div className={sending ? 'outgoing-msg' : 'outgoing-msg not-sent'}>
      <button type="button" className={d.sticker ? 'sticker-msg' : 'bubble'} onClick={() => retryOne(item.key)} disabled={sending}>
        {d.sticker ? <Sticker code={d.sticker} size="big" /> : <p>{d.text ?? preview(d)}</p>}
        <span className="bubble-time" aria-label={label}>
          {clock(item.at)} {sending ? '🕓' : '❗'}
        </span>
      </button>
      {/* While it's simply sending, it looks like any sent message (a clock instead of the tick): no extra line. */}
      {!sending && (
        <p className="outgoing-state" role="alert">
          {label}
          <button type="button" className="link-button" onClick={() => confirm(t('Delete this message?')) && discardOne(item.key)}>
            {t('Delete')}
          </button>
        </p>
      )}
    </div>
  )
}

function dayLabel(iso: string) {
  const day = todayISO(new Date(iso))
  const today = todayISO()
  if (day === today) return t('Today')
  const yesterday = todayISO(new Date(Date.now() - 86_400_000))
  if (day === yesterday) return t('Yesterday')
  return formatDate(day, today)
}

function ChatPhoto({ photoId, caption, onOpen }: { photoId: string; caption?: string; onOpen: () => void }) {
  const url = usePhotoUrl(photoId)
  if (!url) return <span className="chat-photo-loading" />
  const img = (
    <img
      src={url}
      alt={caption ?? ''}
      onClick={(e) => {
        e.stopPropagation()
        onOpen()
      }}
    />
  )
  if (!caption) return img
  return (
    <span className="chat-photo-captioned">
      {img}
      <span className="chat-photo-caption">{caption}</span>
    </span>
  )
}

/** Before sending photos: see them big and type a message under them (like WhatsApp), then send. */
function PhotoCaptionSheet({ files, initial, onClose, onSend }: { files: File[]; initial?: string; onClose: () => void; onSend: (caption: string) => void }) {
  const [caption, setCaption] = useState(initial ?? '')
  const [previews, setPreviews] = useState<string[]>([])
  const [shown, setShown] = useState(0)
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f))
    setPreviews(urls)
    return () => urls.forEach((u) => URL.revokeObjectURL(u))
  }, [files])
  // Grows with the text, up to about 5 lines.
  useEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 130)}px`
  }, [caption])
  const preview = previews[shown] ?? previews[0]
  return createPortal(
    <div className="story composer-story" role="dialog" aria-modal="true" aria-label={t('Send a photo')}>
      <div className="story-card">
        <div className="story-top">
          <div className="story-head">
            <strong>{files.length > 1 ? t('{n} photos', { n: files.length }) : t('Photo')}</strong>
            <button className="story-close" onClick={onClose} aria-label={t('Close')}>
              ×
            </button>
          </div>
        </div>
        <div className="story-media">
          {preview && <img className="story-bg" src={preview} alt="" aria-hidden />}
          {preview && <img className="story-photo" src={preview} alt="" />}
        </div>
        <div className="story-bottom">
          {previews.length > 1 && (
            <div className="photo-review-thumbs">
              {previews.map((u, i) => (
                <button key={u} className={i === shown ? 'selected' : undefined} onClick={() => setShown(i)} aria-label={t('Photo {n}', { n: i + 1 })}>
                  <img src={u} alt="" />
                </button>
              ))}
            </div>
          )}
          <form
            className="story-reply photo-message"
            onSubmit={(e) => {
              e.preventDefault()
              onSend(caption)
            }}
          >
            <textarea
              ref={box}
              rows={1}
              autoFocus
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder={t('Add a message…')}
              aria-label={t('Add a message…')}
              maxLength={1000}
            />
            <button type="submit" aria-label={t('Send')}>
              ↑
            </button>
          </form>
          {files.length > 1 && caption.trim() && <p className="muted small photo-caption-hint">{t('The message goes with the first photo.')}</p>}
        </div>
      </div>
    </div>,
    document.body,
  )
}

/**
 * How far the on-screen keyboard covers the bottom of the page (0 when closed). iPhones do not
 * shrink the page for the keyboard, so the message box is lifted by this much to stay visible.
 */
/**
 * Where the on-screen keyboard starts. `top` is the keyboard's top edge in page coordinates
 * (the bottom of what you can see), so the message box can sit exactly on it. Measuring from the
 * bottom of the screen instead left a gap on iPhone home-screen apps.
 */
function useKeyboard(): { covered: number; top: number | null } {
  const [state, setState] = useState<{ covered: number; top: number | null }>({ covered: 0, top: null })
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => {
      const covered = window.innerHeight - vv.height - vv.offsetTop
      setState(covered > 80 ? { covered, top: vv.offsetTop + vv.height } : { covered: 0, top: null })
    }
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    update()
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])
  return state
}

/** A meal from Food: "🍲 Dinner · Ramen 📍 Ichiran · 😋 Loved it", with its photo if there is one. */
function MealCard({ meal, nameOf }: { meal: NonNullable<ChatData['meal']>; nameOf: (id: string) => string }) {
  const photo = usePhotoUrl(meal.photoId ?? null)
  const slot = SLOTS.find((x) => x.id === meal.slot)
  return (
    <div className="meal-card">
      {meal.photoId && (
        <div className="meal-card-photo-wrap">
          {photo ? <img src={photo} alt="" className="meal-card-photo" /> : <div className="meal-card-photo loading" />}
          {(meal.photoIds?.length ?? 0) > 1 && <span className="meal-thumb-more">📷 {meal.photoIds!.length}</span>}
        </div>
      )}
      <p className="meal-card-slot">
        {slot?.emoji ?? '🍽️'} {t(slot?.label ?? 'Meal')}
        {meal.time && <span className="meal-card-who"> · {meal.time}</span>}
        <span className="meal-card-who">
          {' · '}
          {meal.who === 'both' ? `💕 ${t('Both of us')}` : nameOf(meal.who)}
        </span>
      </p>
      <p className="meal-card-text">{meal.text}</p>
      {(meal.place || meal.rating > 0) && (
        <p className="meal-card-meta">
          {meal.place && `📍 ${meal.place}`}
          {meal.place && meal.rating > 0 && ' · '}
          {meal.rating > 0 && `${RATINGS[meal.rating]} ${t(RATING_LABELS[meal.rating])}`}
        </p>
      )}
    </div>
  )
}

/**
 * Something shared from another screen: its emoji, title and a line about it; tap to open that screen.
 * A note carries its words: shown here (a few lines, tap "Read more" for all), so a private note can be read.
 */
function ShareCard({ share, onOpen }: { share: ShareData; onOpen: () => void }) {
  const [more, setMore] = useState(false)
  const long = (share.text?.length ?? 0) > 220 || (share.text?.split('\n').length ?? 0) > 5
  return (
    <div className="share-card" onClick={(e) => e.stopPropagation()}>
      <button type="button" className="share-card-head" onClick={onOpen}>
        <span className="share-card-emoji" aria-hidden>
          {share.emoji}
        </span>
        <span className="share-card-title">
          <strong>{share.title}</strong>
          {share.sub && <span className="share-card-sub">{share.sub}</span>}
        </span>
        <span className="chevron" aria-hidden>
          ›
        </span>
      </button>
      {share.text && <p className={more ? 'share-card-text' : 'share-card-text clamp'}>{share.text}</p>}
      {share.text && long && (
        <button type="button" className="link-button small" onClick={() => setMore((v) => !v)}>
          {more ? t('Show less') : t('Read more')}
        </button>
      )}
    </div>
  )
}

/** A moment shared into the chat: a small story card; tap to watch it. */
function MomentCard({ moment, onOpen }: { moment: NonNullable<ChatData['moment']>; onOpen: () => void }) {
  const photo = usePhotoUrl(moment.photoId)
  return (
    <button
      className="moment-card"
      onClick={(e) => {
        e.stopPropagation()
        onOpen()
      }}
      style={!moment.photoId ? { background: BACKGROUNDS[moment.bg] ?? BACKGROUNDS.rose } : undefined}
    >
      {photo && <img src={photo} alt="" />}
      {!moment.photoId && <span className="moment-card-text">{moment.text}</span>}
      <span className="moment-card-label">📸 {t('Moment')}</span>
      {moment.caption && <span className="moment-card-caption">{moment.caption}</span>}
    </button>
  )
}

/** Fix a typo in a message (within 15 minutes of sending). */
function EditMessageSheet({ item, onClose, onSaved }: { item: Item<ChatData>; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState(item.data.text ?? '')
  const { busy, error, run } = useSubmit()
  async function save(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    if (await run(() => api.updateItem<ChatData>(item.id, { ...item.data, text: text.trim(), edited: true }))) {
      onSaved()
      onClose()
    }
  }
  return (
    <Sheet title={t('Edit message')} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <textarea className="edit-message" value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={2000} autoFocus aria-label={t('Edit message')} />
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy || !text.trim()}>
          {busy ? t('Saving…') : t('Save')}
        </button>
      </form>
    </Sheet>
  )
}

/** Edit and unsend are allowed for 15 minutes after sending. */
function withinUnsend(m: Item<ChatData>): boolean {
  return Date.now() - new Date(m.createdAt).getTime() < 15 * 60_000
}

type TimelineEntry = { kind: 'msg'; item: Item<ChatData> } | { kind: 'event'; item: Item<ChatEventData> }

/** Messages and chat changes, in the order they happened. */
function mergeTimeline(messages: Item<ChatData>[], events: Item<ChatEventData>[]): TimelineEntry[] {
  const out: TimelineEntry[] = []
  let e = 0
  for (const m of messages) {
    while (e < events.length && timeKey(events[e].createdAt) <= timeKey(m.createdAt)) out.push({ kind: 'event', item: events[e++] })
    out.push({ kind: 'msg', item: m })
  }
  while (e < events.length) out.push({ kind: 'event', item: events[e++] })
  return out
}

/** "29 Nov, 10:46 PM" */
function eventTime(iso: string) {
  return formatDayTime(iso)
}

/** "🤗 Sam sent you a hug", with our two avatars doing it. Tap to play it again. */
function AvatarMessage({ action, from, mine, name, genderOf }: { action: string; from: string; mine: boolean; name: string; genderOf: (id: string) => string | null | undefined }) {
  const avatars = useItems<AvatarData>('avatar')
  const [play, setPlay] = useState(0)
  const a = actionOf(action)
  const ids = [...new Set((avatars.data ?? []).map((x) => x.owner))]
  const other = ids.find((id) => id !== from) ?? 'partner'
  return (
    <div
      className="avatar-card"
      onClick={(e) => {
        e.stopPropagation()
        setPlay((p) => p + 1)
      }}
    >
      <AvatarScene left={avatarOf(avatars.data, from, mine ? 0 : 1, genderOf(from))} right={avatarOf(avatars.data, other, mine ? 1 : 0, genderOf(other))} action={action} play={play} small />
      <p className="avatar-caption">
        {a.emoji} {mine ? t('You: {what}', { what: t(a.label) }) : `${name} ${t(a.sent)}`}
      </p>
    </div>
  )
}
