import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../../lib/api'
import { sendChat } from '../../lib/outbox'
import { timeAgo } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { OnlineDot } from './MomentsBar'
import { t } from '../../lib/i18n'
import { haptic, popReaction } from '../../lib/motion'
import { usePhotoUrl } from '../../lib/photos'
import type { Item, Space } from '../../lib/types'
import type { ChatData } from '../chat/ChatScreen'
import { BACKGROUNDS, type MomentData, type MomentSeenData } from './momentsLogic'

const PHOTO_MS = 5000
const TEXT_MS = 4500
const QUICK = ['❤️', '😂', '😍', '😮', '🔥', '🥺']

/**
 * Full-screen moments, like stories: bars across the top, tap the right side for next and the
 * left for back, hold to pause, swipe down to close. Your partner's can be replied to or reacted to.
 */
export function MomentViewer(props: {
  space: Space
  owner: string
  moments: Item<MomentData>[]
  start: number
  seenItem: Item<MomentSeenData> | null
  partnerSeenUpTo: string
  onClose: () => void
  onChanged: () => void
}) {
  const { space, moments } = props
  const [index, setIndex] = useState(props.start)
  const [elapsed, setElapsed] = useState(0)
  const [paused, setPaused] = useState(false)
  const [ready, setReady] = useState(false)
  const [reply, setReply] = useState('')
  const [drag, setDrag] = useState(0)
  const [sent, setSent] = useState<string | null>(null)
  const [portrait, setPortrait] = useState(true)
  const press = useRef<{ x: number; y: number; at: number } | null>(null)
  const mine = props.owner === space.me
  const m = moments[index]
  const name = mine ? t('Me') : (space.members.find((x) => x.id === props.owner)?.displayName ?? '')
  const photo = usePhotoUrl(m?.data.photoId)
  const duration = m?.data.photoId ? PHOTO_MS : TEXT_MS
  const typing = reply.length > 0
  // Reactions and replies to this moment arrive as chat messages that quote it.
  const chat = useItems<ChatData>('chat', 300)
  const responses = (chat.data ?? []).filter((c) => c.data.replyTo?.id === m?.id && c.owner !== space.me && !c.data.unsent).reverse()

  // Text moments are ready at once; photos once loaded.
  useEffect(() => {
    setElapsed(0)
    setReady(!m?.data.photoId)
  }, [index, m?.data.photoId])

  // Watching my partner's moment marks it seen (moves forward only).
  useEffect(() => {
    if (!m || mine) return
    const last = props.seenItem?.data.lastSeenAt ?? ''
    if (m.createdAt <= last) return
    const data: MomentSeenData = { lastSeenAt: m.createdAt }
    ;(props.seenItem ? api.updateItem(props.seenItem.id, data) : api.addItem('moment_seen', data)).then(props.onChanged, () => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m?.id])

  // The clock for the bars.
  useEffect(() => {
    if (!m || !ready || paused || typing || drag) return
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      setElapsed((e) => {
        const next = e + (now - last)
        last = now
        return next
      })
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [m, ready, paused, typing, drag])

  useEffect(() => {
    if (elapsed >= duration) go(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed, duration])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') props.onClose()
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  })

  function go(step: number) {
    const next = index + step
    if (next >= moments.length) return props.onClose()
    setIndex(Math.max(0, next))
    setElapsed(0)
    haptic(6)
  }

  function down(e: React.PointerEvent) {
    press.current = { x: e.clientX, y: e.clientY, at: performance.now() }
    setPaused(true)
  }
  function move(e: React.PointerEvent) {
    const p = press.current
    if (p) setDrag(Math.max(0, e.clientY - p.y))
  }
  function up(e: React.PointerEvent) {
    const p = press.current
    press.current = null
    setPaused(false)
    if (!p) return
    const dy = e.clientY - p.y
    setDrag(0)
    if (dy > 110) return props.onClose() // swipe down
    const held = performance.now() - p.at > 280
    if (held || Math.abs(dy) > 12) return // a hold just pauses
    go(e.clientX < window.innerWidth / 3 ? -1 : 1)
  }

  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  /** Goes through the chat outbox: shown at once, never lost, retried if there's no signal. */
  async function send(text: string) {
    if (!m || !text.trim() || sending) return
    setSending(true)
    setFailed(null)
    const data: ChatData = {
      text: text.trim(),
      replyTo: { id: m.id, owner: m.owner, preview: `📸 ${m.data.caption || m.data.text || t('Moment')}` },
    }
    try {
      await sendChat(data as Record<string, unknown>)
      setReply('')
      setSent(text.trim())
      setTimeout(() => setSent(null), 1400)
    } catch {
      setFailed(t('Couldn’t send. Please try again.'))
    } finally {
      setSending(false)
    }
  }

  async function remove() {
    if (!m || !window.confirm(t('Delete this moment?'))) return
    try {
      await api.removeItem(m.id)
    } catch {
      setFailed(t('Couldn’t delete it. Please try again.'))
      return
    }
    if (m.data.photoId) api.removePhoto(m.data.photoId).catch(() => {})
    props.onChanged()
    if (moments.length <= 1) props.onClose()
    else setIndex((i) => Math.min(i, moments.length - 2))
  }

  if (!m) return null
  const seenByPartner = props.partnerSeenUpTo >= m.createdAt

  return createPortal(
    <div className="story" role="dialog" aria-modal="true" aria-label={t("{name}'s moments", { name })} style={{ ['--drag' as string]: `${drag}px` }}>
      <div className="story-card">
        <div className="story-media" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {m.data.photoId ? (
            photo ? (
              <>
                {/* Like stories: portrait photos fill the screen; others sit on a blurred copy of themselves. */}
                <img className="story-bg" src={photo} alt="" aria-hidden draggable={false} />
                <img
                  className={portrait ? 'story-photo fill' : 'story-photo'}
                  src={photo}
                  alt={m.data.caption || t('Moment')}
                  onLoad={(e) => {
                    setPortrait(e.currentTarget.naturalHeight >= e.currentTarget.naturalWidth * 1.15)
                    setReady(true)
                  }}
                  draggable={false}
                />
              </>
            ) : (
              <div className="story-loading" />
            )
          ) : (
            <div className="story-text" style={{ background: BACKGROUNDS[m.data.bg] ?? BACKGROUNDS.rose }}>
              <p>{m.data.text}</p>
            </div>
          )}
          {m.data.caption && m.data.photoId && <p className="story-caption">{m.data.caption}</p>}
        </div>

        <div className="story-top">
          <div className="story-bars">
            {moments.map((x, i) => (
              <span key={x.id}>
                <span style={{ width: i < index ? '100%' : i > index ? '0%' : `${Math.min(100, (elapsed / duration) * 100)}%` }} />
              </span>
            ))}
          </div>
          <div className="story-head">
            <strong>{name}</strong>
            {!mine && <OnlineDot member={props.owner} />}
            <span>{timeAgo(m.createdAt)}</span>
            {paused && <span aria-hidden>❚❚</span>}
            <button className="story-close" onClick={props.onClose} aria-label={t('Close')}>
              ×
            </button>
          </div>
        </div>

        <div className="story-bottom">
          {mine ? (
            <div className="story-own">
              <span>{seenByPartner || responses.length ? `👀 ${t('Seen')}` : t('Not seen yet')}</span>
              {responses.length > 0 && (
                <span className="story-responses" aria-label={t('Reactions')}>
                  {responses.slice(-4).map((r) => (
                    <span key={r.id} className="story-response">
                      {r.data.text}
                    </span>
                  ))}
                </span>
              )}
              <button onClick={remove} aria-label={t('Delete this moment?')}>
                🗑
              </button>
              {failed && <p className="story-sent failed">{failed}</p>}
            </div>
          ) : (
            <>
              {sent && <p className="story-sent">{t('Sent ✓')}</p>}
              {failed && <p className="story-sent failed">{failed}</p>}
              {!typing && (
                <div className="story-quick">
                  {QUICK.map((e) => (
                    <button
                      key={e}
                      onClick={(ev) => {
                        popReaction(e, ev.currentTarget)
                        send(e)
                      }}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              )}
              <form
                className="story-reply"
                onSubmit={(e) => {
                  e.preventDefault()
                  send(reply)
                }}
              >
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder={t('Reply to {name}…', { name })}
                  aria-label={t('Reply to {name}…', { name })}
                  enterKeyHint="send"
                  maxLength={500}
                />
                {typing && (
                  <button aria-label={t('Send')} disabled={sending}>
                    ↑
                  </button>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
