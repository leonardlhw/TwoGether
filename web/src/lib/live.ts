import { getToken, setToken } from './api'

/**
 * The live connection to the server (a WebSocket at /ws).
 *
 * After connecting it sends "AUTH <token>". The server then sends {"type":"changed","topic":"mood"}
 * whenever something changes, and the screens showing that topic reload it. After any reconnect,
 * listeners get "*" so every screen reloads whatever it may have missed.
 */

export type LiveStatus = 'connecting' | 'live' | 'offline'

type TopicListener = (topic: string, item?: unknown) => void

const topicListeners = new Set<TopicListener>()
const statusListeners = new Set<(status: LiveStatus) => void>()

let socket: WebSocket | null = null
let status: LiveStatus = 'offline'
let wanted = false
let attempts = 0
let retryTimer: ReturnType<typeof setTimeout> | undefined
let pingTimer: ReturnType<typeof setInterval> | undefined

function setStatus(next: LiveStatus) {
  status = next
  statusListeners.forEach((listener) => listener(next))
}

function emit(topic: string, item?: unknown) {
  topicListeners.forEach((listener) => listener(topic, item))
}

/** When we last heard anything from the server on this connection (a dead one goes quiet). */
let lastHeard = 0
let probeTimer: ReturnType<typeof setTimeout> | undefined

/** Drop the current connection (it may be dead without knowing it) and open a fresh one now. */
function reconnectNow() {
  const old = socket
  socket = null // first, so the old connection's close event is ignored
  clearInterval(pingTimer)
  clearTimeout(probeTimer)
  try {
    old?.close()
  } catch {
    // already gone
  }
  attempts = 0
  if (wanted) connect()
}

/**
 * Is the connection really alive? Phones freeze web apps in the background and the socket can die
 * without telling us. Ask the server (PING) and reconnect if it doesn't answer within 3 seconds.
 */
function checkAlive() {
  if (!wanted) return
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    if (!socket) reconnectNow()
    return
  }
  const asked = Date.now()
  try {
    socket.send('PING')
  } catch {
    reconnectNow()
    return
  }
  clearTimeout(probeTimer)
  probeTimer = setTimeout(() => lastHeard < asked && reconnectNow(), 3000)
}

function connect() {
  const token = getToken()
  if (!wanted || !token || socket) return
  clearTimeout(retryTimer)
  setStatus('connecting')

  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)
  socket = ws

  ws.onopen = () => ws.send(`AUTH ${token}`)

  ws.onmessage = (event) => {
    if (socket !== ws) return
    lastHeard = Date.now()
    if (event.data === 'PONG') return
    let message: { type?: string; topic?: string; from?: string; online?: string[]; lastActive?: Record<string, string>; data?: Record<string, unknown>; item?: unknown }
    try {
      message = JSON.parse(String(event.data))
    } catch {
      return
    }
    if (message.type === 'ready') {
      attempts = 0
      setStatus('live')
      sendVisibility()
      clearInterval(pingTimer)
      // Hosting proxies close quiet connections; a ping every 20 s keeps this one open, and if
      // nothing at all comes back for 45 s the connection is dead: open a new one.
      pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send('PING')
        if (Date.now() - lastHeard > 45_000) reconnectNow()
      }, 20_000)
      emit('*')
    } else if (message.type === 'changed' && message.topic) {
      emit(message.topic, message.item)
    } else if (message.type === 'presence' && message.online) {
      online = message.online
      if (message.lastActive) lastActive = { ...lastActive, ...message.lastActive }
      presenceListeners.forEach((l) => l())
    } else if (message.type === 'relay' && message.from && message.data) {
      const { from, data } = message
      relayListeners.forEach((l) => l(from, data))
    } else if (message.type === 'notice') {
      // A notification that would have buzzed the phone, but I'm using the app: shown in here instead.
      noticeListeners.forEach((l) => l(message as unknown as Notice))
    } else if (message.type === 'typing' && message.from) {
      typingUntil[message.from] = Date.now() + 4000
      presenceListeners.forEach((l) => l())
      setTimeout(() => presenceListeners.forEach((l) => l()), 4100)
    }
  }

  ws.onclose = (event) => {
    if (socket !== ws) return // an older connection we already replaced: ignore it
    socket = null
    clearInterval(pingTimer)
    setStatus('offline')
    if (event.code === 1008) {
      setToken(null) // the server rejected our token: sign in again
      return
    }
    if (wanted) {
      // Try again after 1 s, 2 s, 4 s ... up to 10 s (a shaky connection comes back quickly).
      const delay = Math.min(10_000, 1000 * 2 ** attempts++)
      retryTimer = setTimeout(connect, delay)
    }
  }
}

/**
 * Phones pause web apps in the background. Coming back: catch up on anything missed straight away,
 * and make sure the live connection still works (reconnecting if it silently died).
 */
let lastWake = 0
function onWake() {
  if (!wanted || document.visibilityState !== 'visible') return
  const now = Date.now()
  if (now - lastWake < 1000) return // visibility, focus and pageshow often fire together
  lastWake = now
  emit('*')
  if (!socket) {
    attempts = 0
    connect()
  } else checkAlive()
}

/** A notification arrived while the app is open: whatever it's about, show it now. */
export function nudgeLive(topic?: string) {
  emit(topic || '*')
  checkAlive()
}

/** Tell the server whether I'm looking at the app, so it doesn't send phone notifications while I am. */
function sendVisibility() {
  if (socket?.readyState !== WebSocket.OPEN) return
  try {
    socket.send(document.visibilityState === 'visible' ? 'VISIBLE' : 'HIDDEN')
  } catch {
    // reconnecting anyway
  }
}

/** Leaving the page (closing the app): definitely not looking any more. */
function sendHidden() {
  try {
    if (socket?.readyState === WebSocket.OPEN) socket.send('HIDDEN')
  } catch {
    // gone anyway
  }
}

export interface Notice {
  titleEn: string
  bodyEn: string
  titleZh: string
  bodyZh: string
  tag: string
}
const noticeListeners = new Set<(n: Notice) => void>()
/** Notifications that arrive while the app is open (instead of on the phone). */
export function onNotice(listener: (n: Notice) => void): () => void {
  noticeListeners.add(listener)
  return () => void noticeListeners.delete(listener)
}

export function startLive(): void {
  if (wanted) return
  wanted = true
  document.addEventListener('visibilitychange', sendVisibility)
  window.addEventListener('pagehide', sendHidden)
  document.addEventListener('visibilitychange', onWake)
  window.addEventListener('online', onWake)
  window.addEventListener('focus', onWake)
  window.addEventListener('pageshow', onWake)
  // Notifications reach the phone even when the socket is dead: the service worker tells us.
  navigator.serviceWorker?.addEventListener('message', (e) => {
    const d = e.data as { type?: string; tag?: string } | null
    if (d?.type === 'push') nudgeLive(d.tag === 'chat' ? 'chat' : '*')
  })
  connect()
}

export function stopLive(): void {
  wanted = false
  clearTimeout(retryTimer)
  clearInterval(pingTimer)
  document.removeEventListener('visibilitychange', sendVisibility)
  window.removeEventListener('pagehide', sendHidden)
  document.removeEventListener('visibilitychange', onWake)
  window.removeEventListener('online', onWake)
  window.removeEventListener('focus', onWake)
  window.removeEventListener('pageshow', onWake)
  const old = socket
  socket = null // set first, so the old connection's close event is ignored
  old?.close()
  setStatus('offline')
}

// Who has the app open, and who is typing (until when), from the server's live events.
let online: string[] = []
/** When each of us last had the app open on screen (ISO time), as the server last told us. */
let lastActive: Record<string, string> = {}
const typingUntil: Record<string, number> = {}
const presenceListeners = new Set<() => void>()
let lastTypingSent = 0

export function onPresence(listener: () => void): () => void {
  presenceListeners.add(listener)
  return () => presenceListeners.delete(listener)
}

export function isOnline(memberId: string): boolean {
  return status === 'live' && online.includes(memberId)
}

/** When `memberId` last had the app open, or undefined if we don't know yet. */
export function lastActiveOf(memberId: string): string | undefined {
  return lastActive[memberId]
}

export function isTyping(memberId: string): boolean {
  return (typingUntil[memberId] ?? 0) > Date.now()
}

/** Tells the partner "typing…"; sent at most every 2.5 seconds. */
export function sendTyping(): void {
  const now = Date.now()
  if (socket?.readyState === WebSocket.OPEN && now - lastTypingSent > 2500) {
    lastTypingSent = now
    socket.send('TYPING')
  }
}

export function onTopic(listener: TopicListener): () => void {
  topicListeners.add(listener)
  return () => topicListeners.delete(listener)
}

export function getLiveStatus(): LiveStatus {
  return status
}

export function onLiveStatus(listener: (status: LiveStatus) => void): () => void {
  statusListeners.add(listener)
  return () => statusListeners.delete(listener)
}

/** Every screen reloads its data now (pull to refresh). */
export function refreshAll(): void {
  emit('*')
}

type RelayListener = (from: string, data: Record<string, unknown>) => void
const relayListeners = new Set<RelayListener>()

/** A live, unsaved moment for my partner (live touch, a drawing stroke). Dropped if we're offline. */
export function sendRelay(data: Record<string, unknown>): boolean {
  if (socket?.readyState !== WebSocket.OPEN) return false
  socket.send(`RELAY ${JSON.stringify(data)}`)
  return true
}

export function onRelay(listener: RelayListener): () => void {
  relayListeners.add(listener)
  return () => relayListeners.delete(listener)
}
