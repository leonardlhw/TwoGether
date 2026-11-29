import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { formatDate, todayISO } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { shrinkImage, usePhotoUrl } from '../../lib/photos'
import type { Item, Space } from '../../lib/types'

export interface ChatData {
  text?: string
  photoId?: string
}

const READ_KEY = 'twogether.chatRead'

function lastRead(): string {
  try {
    return localStorage.getItem(READ_KEY) ?? ''
  } catch {
    return ''
  }
}

/** Partner's messages newer than the last one I saw on this phone. */
export function unreadCount(messages: Item<ChatData>[] | null, me: string): number {
  if (!messages) return 0
  const seen = lastRead()
  return messages.filter((m) => m.owner !== me && m.createdAt > seen).length
}

function clock(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function ChatScreen(props: { space: Space; messages: Item<ChatData>[] | null; onSent: () => void }) {
  const { space } = props
  const [text, setText] = useState('')
  const [viewing, setViewing] = useState<string | null>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const { busy, error, run } = useSubmit()
  const keyboard = useKeyboardOffset()
  // The server sends newest first; a chat reads oldest first.
  const list = [...(props.messages ?? [])].reverse()
  const newest = list.at(-1)

  // Mark everything as read while the chat is open, and keep the newest message in view.
  useEffect(() => {
    if (newest) {
      try {
        localStorage.setItem(READ_KEY, newest.createdAt)
      } catch {
        // not important
      }
    }
  }, [newest])
  useLayoutEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' })
  }, [newest?.id, keyboard])

  async function send(e?: FormEvent) {
    e?.preventDefault()
    const message = text.trim()
    if (!message) return
    setText('')
    if (!(await run(() => api.addItem<ChatData>('chat', { text: message })))) setText(message)
    props.onSent()
  }

  async function sendPhoto(file: File) {
    await run(async () => {
      const photoId = await api.uploadPhoto(await shrinkImage(file))
      await api.addItem<ChatData>('chat', { photoId })
    })
    props.onSent()
  }

  async function remove(m: Item<ChatData>) {
    if (m.owner === space.me && window.confirm(t('Delete this message for both of you?'))) {
      await run(() => api.removeItem(m.id))
      props.onSent()
    }
  }

  const partner = space.members.find((m) => m.id !== space.me)
  let lastDay = ''

  return (
    <>
      <div className="chat-log">
        {props.messages && list.length === 0 && (
          <div className="chat-empty">
            <p aria-hidden>💬</p>
            <p className="muted">{partner ? t('Say hi to {name}!', { name: partner.displayName }) : t('Your partner has not joined yet.')}</p>
          </div>
        )}
        {list.map((m) => {
          const day = m.createdAt.slice(0, 10)
          const showDay = day !== lastDay
          lastDay = day
          const mine = m.owner === space.me
          return (
            <div key={m.id}>
              {showDay && <p className="chat-day">{dayLabel(m.createdAt)}</p>}
              <div className={mine ? 'bubble-row mine' : 'bubble-row'}>
                <div className={m.data.photoId ? 'bubble photo' : 'bubble'} onDoubleClick={() => remove(m)} onContextMenu={(e) => { e.preventDefault(); remove(m) }}>
                  {m.data.photoId && <ChatPhoto photoId={m.data.photoId} onOpen={() => setViewing(m.data.photoId!)} />}
                  {m.data.text && <p>{m.data.text}</p>}
                  <span className="bubble-time">{clock(m.createdAt)}</span>
                </div>
              </div>
            </div>
          )
        })}
        <div ref={bottom} />
      </div>

      <form className="composer" onSubmit={send} style={{ bottom: keyboard > 0 ? keyboard : undefined }}>
        <button type="button" className="icon-button composer-photo" onClick={() => fileInput.current?.click()} disabled={busy} aria-label={t('Send a photo')}>
          📷
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) sendPhoto(file)
          }}
        />
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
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
        <button className="composer-send" disabled={!text.trim()} aria-label={t('Send')}>
          ↑
        </button>
      </form>
      {error && <p className="error chat-error">{error}</p>}

      {viewing && <PhotoViewer photoId={viewing} onClose={() => setViewing(null)} />}
    </>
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

function ChatPhoto({ photoId, onOpen }: { photoId: string; onOpen: () => void }) {
  const url = usePhotoUrl(photoId)
  return url ? <img src={url} alt="" onClick={onOpen} /> : <span className="chat-photo-loading" />
}

function PhotoViewer({ photoId, onClose }: { photoId: string; onClose: () => void }) {
  const url = usePhotoUrl(photoId)
  return (
    <div className="viewer" onClick={onClose} role="dialog" aria-label={t('Photo')}>
      {url && <img src={url} alt="" />}
      <button className="viewer-close" aria-label={t('Close sheet')}>
        ×
      </button>
    </div>
  )
}

/**
 * How far the on-screen keyboard covers the bottom of the page (0 when closed). iPhones do not
 * shrink the page for the keyboard, so the message box is lifted by this much to stay visible.
 */
function useKeyboardOffset(): number {
  const [offset, setOffset] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => {
      const covered = window.innerHeight - vv.height - vv.offsetTop
      setOffset(covered > 80 ? covered : 0)
    }
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    update()
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])
  return offset
}
