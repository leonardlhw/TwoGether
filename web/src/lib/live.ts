import { getToken, setToken } from './api'

/**
 * The live connection to the server (a WebSocket at /ws).
 *
 * After connecting it sends "AUTH <token>". The server then sends {"type":"changed","topic":"mood"}
 * whenever something changes, and the screens showing that topic reload it. After any reconnect,
 * listeners get "*" so every screen reloads whatever it may have missed.
 */

export type LiveStatus = 'connecting' | 'live' | 'offline'

type TopicListener = (topic: string) => void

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

function emit(topic: string) {
  topicListeners.forEach((listener) => listener(topic))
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
    if (socket !== ws || event.data === 'PONG') return
    let message: { type?: string; topic?: string; from?: string; online?: string[]; data?: Record<string, unknown> }
    try {
      message = JSON.parse(String(event.data))
    } catch {
      return
    }
    if (message.type === 'ready') {
      attempts = 0
      setStatus('live')
      clearInterval(pingTimer)
      // Hosting proxies close quiet connections; a ping every 25 s keeps this one open.
      pingTimer = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('PING'), 25_000)
      emit('*')
    } else if (message.type === 'changed' && message.topic) {
      emit(message.topic)
    } else if (message.type === 'presence' && message.online) {
      online = message.online
      presenceListeners.forEach((l) => l())
    } else if (message.type === 'relay' && message.from && message.data) {
      const { from, data } = message
      relayListeners.forEach((l) => l(from, data))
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
      // Try again after 1 s, 2 s, 4 s ... up to 30 s.
      const delay = Math.min(30_000, 1000 * 2 ** attempts++)
      retryTimer = setTimeout(connect, delay)
    }
  }
}

/** Phones pause web apps in the background; reconnect straight away when it comes back. */
function onWake() {
  if (wanted && !socket && document.visibilityState === 'visible') {
    attempts = 0
    connect()
  }
}

export function startLive(): void {
  if (wanted) return
  wanted = true
  document.addEventListener('visibilitychange', onWake)
  window.addEventListener('online', onWake)
  connect()
}

export function stopLive(): void {
  wanted = false
  clearTimeout(retryTimer)
  clearInterval(pingTimer)
  document.removeEventListener('visibilitychange', onWake)
  window.removeEventListener('online', onWake)
  const old = socket
  socket = null // set first, so the old connection's close event is ignored
  old?.close()
  setStatus('offline')
}

// Who has the app open, and who is typing (until when), from the server's live events.
let online: string[] = []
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
