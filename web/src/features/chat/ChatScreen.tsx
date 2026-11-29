import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { usePhotoPicker } from '../../components/PhotoPicker'
import { PhotoViewer } from '../../components/PhotoViewer'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { formatDate, todayISO } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import type { Item, Space } from '../../lib/types'
import { Sticker, StickerPanel } from './StickerPanel'
import { rememberSticker } from './stickers'

export interface ChatData {
  text?: string
  photoId?: string
  /** See stickers.ts: 'e:🥰', 'w:Miss you 🥺' or 'p:<photoId>'. */
  sticker?: string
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
  const [viewing, setViewing] = useState<number | null>(null)
  const [stickersOpen, setStickersOpen] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)
  const { busy, error, run } = useSubmit()
  const keyboard = useKeyboardOffset()
  // The server sends newest first; a chat reads oldest first.
  const list = [...(props.messages ?? [])].reverse()
  const newest = list.at(-1)
  const photoIds = list.filter((m) => m.data.photoId).map((m) => m.data.photoId!)
  const closeViewer = useCallback(() => setViewing(null), [])
  const photos = usePhotoPicker(async (ids) => {
    for (const photoId of ids) await api.addItem<ChatData>('chat', { photoId })
    props.onSent()
  })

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
  }, [newest?.id, keyboard, stickersOpen])

  async function send(e?: FormEvent) {
    e?.preventDefault()
    const message = text.trim()
    if (!message) return
    setText('')
    if (!(await run(() => api.addItem<ChatData>('chat', { text: message })))) setText(message)
    props.onSent()
  }

  async function sendSticker(sticker: string) {
    rememberSticker(sticker)
    await run(() => api.addItem<ChatData>('chat', { sticker }))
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
      <div className={stickersOpen ? 'chat-log with-stickers' : 'chat-log'}>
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
          const removeOnHold = {
            onDoubleClick: () => remove(m),
            onContextMenu: (e: MouseEvent) => {
              e.preventDefault()
              remove(m)
            },
          }
          return (
            <div key={m.id}>
              {showDay && <p className="chat-day">{dayLabel(m.createdAt)}</p>}
              <div className={mine ? 'bubble-row mine' : 'bubble-row'}>
                {m.data.sticker ? (
                  <div className={m.id === newest?.id ? 'sticker-msg pop' : 'sticker-msg'} {...removeOnHold}>
                    <Sticker code={m.data.sticker} size="big" />
                    <span className="bubble-time">{clock(m.createdAt)}</span>
                  </div>
                ) : (
                  <div className={m.data.photoId ? 'bubble photo' : 'bubble'} {...removeOnHold}>
                    {m.data.photoId && <ChatPhoto photoId={m.data.photoId} onOpen={() => setViewing(photoIds.indexOf(m.data.photoId!))} />}
                    {m.data.text && <p>{m.data.text}</p>}
                    <span className="bubble-time">{clock(m.createdAt)}</span>
                  </div>
                )}
              </div>
            </div>
          )
        })}
        {photos.status && <p className="chat-day">{photos.status}</p>}
        <div ref={bottom} />
      </div>

      <div className="composer-wrap" style={{ bottom: keyboard > 0 ? keyboard : undefined }}>
        {stickersOpen && keyboard === 0 && <StickerPanel onPick={sendSticker} busy={busy} />}
        <form className="composer" onSubmit={send}>
          <button type="button" className="icon-button composer-photo" onClick={photos.pick} disabled={photos.busy} aria-label={t('Send photos')}>
            📷
          </button>
          {photos.element}
          <button
            type="button"
            className={stickersOpen ? 'icon-button composer-photo on' : 'icon-button composer-photo'}
            onClick={() => setStickersOpen((v) => !v)}
            aria-label={t('Stickers')}
            aria-pressed={stickersOpen}
          >
            😊
          </button>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={() => setStickersOpen(false)}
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
      </div>
      {(error || photos.error) && <p className="error chat-error">{error || photos.error}</p>}

      {viewing !== null && viewing >= 0 && <PhotoViewer photoIds={photoIds} start={viewing} onClose={closeViewer} />}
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
