import { planLine } from '../food/PlanToEat'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { useItems } from '../../lib/hooks'
import { popupSlot } from '../../lib/popupSlot'
import { t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import type { Item, Space } from '../../lib/types'
import { avatarOf, type AvatarData } from '../avatar/avatarLogic'
import { AvatarScene } from '../avatar/AvatarScene'
import type { Tab } from '../Shell'
import { answerOf, waitingForMe, type Answer, type AskData } from './askLogic'

const SEEN_KEY = 'twogether.asksIncomingSeen'

function readSeen(): Set<string> | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY)
    return raw ? new Set(JSON.parse(raw) as string[]) : null
  } catch {
    return new Set()
  }
}
function writeSeen(seen: Set<string>) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-300)))
  } catch {
    // shown again next time, at worst
  }
}
/** A request, or the same one begged for again (puppy eyes), pops up once each. */
const keyOf = (a: Item<AskData>) => `${a.id}:${a.data.begs ?? 0}`

/**
 * My partner asks me something ("Can I…?"): a pop-up on any screen, with their avatar begging, and
 * the answer buttons right there. Also when I come back after being away. Once per request (and
 * again if they beg with puppy eyes).
 */
export function AskIncomingPopup({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const asks = useItems<AskData>('ask')
  const avatars = useItems<AvatarData>('avatar')
  const [seen, setSeen] = useState<Set<string> | null>(readSeen)
  const [answered, setAnswered] = useState<{ item: Item<AskData>; answer: Answer } | null>(null)
  const [reason, setReason] = useState('')
  const { busy, error, run } = useSubmit()

  // First time on this phone: only new requests from now on pop up.
  useEffect(() => {
    if (seen || !asks.data) return
    const all = new Set(waitingForMe(asks.data, space.me).map(keyOf))
    writeSeen(all)
    setSeen(all)
  }, [seen, asks.data, space.me])

  if (!seen || !asks.data) return null
  const next = answered?.item ?? waitingForMe(asks.data, space.me).find((a) => !seen.has(keyOf(a)))
  if (!next) return null
  const req: Item<AskData> = next
  const d = req.data
  const from = space.members.find((m) => m.id === next.owner)
  const face = (id: string) => avatarOf(avatars.data, id, Math.max(0, space.members.findIndex((m) => m.id === id)), space.members.find((m) => m.id === id)?.gender)

  function done(item: Item<AskData>) {
    const all = new Set(seen)
    all.add(keyOf(item))
    writeSeen(all)
    setSeen(all)
    setAnswered(null)
    setReason('')
  }

  /** Not now: the request stays waiting, and they see I'm thinking about it. */
  async function thinkFirst(item: Item<AskData>) {
    done(item)
    if (!item.data.thinkingAt) await run(() => api.updateItem(item.id, { ...item.data, thinkingAt: new Date().toISOString() }))
  }

  async function answer(a: Answer, el: Element) {
    const data: AskData = { ...d, answer: a, reason: reason.trim(), counter: '', answeredAt: new Date().toISOString(), auto: false }
    if (await run(() => api.updateItem(req.id, data))) {
      setAnswered({ item: req, answer: a })
      celebrate(a === 'yes' ? ['🥳', '🎉', '✅'] : ['🙅', '❌', '💢'], el, a === 'yes' ? 24 : 14)
      // Let my avatar act it out for a moment, then close.
      setTimeout(() => done(req), 1800)
    }
  }

  const mine = answered ? answerOf(answered.answer) : null
  return createPortal(
    <div className="sheet-backdrop ask-popup-backdrop" role="dialog" aria-modal="true" aria-label={t('{name} asks', { name: from?.displayName ?? '' })}>
      <div className={mine ? `ask-popup incoming a-${mine.value}` : 'ask-popup incoming'}>
        <AvatarScene
          key={mine ? 'answered' : keyOf(next)}
          left={face(space.me)}
          right={face(next.owner)}
          action={mine?.value ?? null}
          speech={mine ? { side: 'left', text: t(mine.speech) } : { side: 'right', text: (d.begs ?? 0) > 0 ? t('Pleeease? 🥺') : t('Can I? 🥺') }}
        />
        <p className="eyebrow">
          🙋 {t('{name} asks', { name: from?.displayName ?? '' })}
          {d.begs ? ` · 🥺×${d.begs}` : ''}
        </p>
        <h2>
          {d.emoji} {d.title}
        </h2>
        {d.note && <p className="muted">“{d.note}”</p>}
        {d.then && <p className="ask-then-line">🍽️ {t('YES adds to Plan to eat:')} {planLine(d.then.data)}</p>}
        {!mine && (
          <>
            <input
              className="input ask-popup-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('Reason (optional)')}
              maxLength={140}
              aria-label={t('Reason (optional)')}
            />
            <div className="ask-answers">
              <button className="ask-answer a-yes" onClick={(e) => answer('yes', e.currentTarget)} disabled={busy}>
                🥳 {t('LET’S GO!')}
              </button>
              <button className="ask-answer a-no" onClick={(e) => answer('no', e.currentTarget)} disabled={busy}>
                🙅 {t('NOOOOOOO')}
              </button>
            </div>
            {error && <p className="error">{error}</p>}
            <div className="ask-popup-actions">
              <button
                className="link-button small"
                onClick={() => {
                  done(next)
                  goTo('asks')
                }}
              >
                🤔 {t('Maybe, or suggest something else…')}
              </button>
              <button className="link-button small" onClick={() => thinkFirst(req)} disabled={busy}>
                ⏳ {t('Let me think a moment…')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    popupSlot('ask-incoming'),
  )
}
