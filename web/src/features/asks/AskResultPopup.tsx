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
import { answerOf, MAX_BEGS, type AskData } from './askLogic'
import type { Tab } from '../Shell'

const SEEN_KEY = 'twogether.askAnswersSeen'

/** Answers to my requests I've already been shown (id + when answered), kept on this phone. */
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
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-200)))
  } catch {
    // shown again next time, at worst
  }
}
const keyOf = (a: Item<AskData>) => `${a.id}:${a.data.answeredAt ?? a.updatedAt}`

/**
 * When my partner answers one of my "Can I?" requests: a pop-up on whatever screen I'm on, with our
 * avatars acting it out. If I was offline or the app was closed, it pops up when I'm back. Once per answer.
 */
export function AskResultPopup({ space, goTo }: { space: Space; goTo: (tab: Tab) => void }) {
  const asks = useItems<AskData>('ask')
  const avatars = useItems<AvatarData>('avatar')
  const [seen, setSeen] = useState<Set<string> | null>(readSeen)
  const { busy, run } = useSubmit()

  // First time on this phone: don't pop up every old answer, only new ones from now on.
  useEffect(() => {
    if (seen || !asks.data) return
    const all = new Set(asks.data.filter((a) => a.owner === space.me && a.data.answer).map(keyOf))
    writeSeen(all)
    setSeen(all)
  }, [seen, asks.data, space.me])

  if (!seen || !asks.data) return null
  const week = Date.now() - 7 * 86_400_000
  const next = asks.data
    .filter((a) => a.owner === space.me && a.data.answer && !seen.has(keyOf(a)) && new Date(a.data.answeredAt ?? a.updatedAt).getTime() > week)
    .sort((a, b) => (a.data.answeredAt ?? '').localeCompare(b.data.answeredAt ?? ''))[0]
  if (!next) return null

  const d = next.data
  const ans = answerOf(d.answer)!
  const partner = space.members.find((m) => m.id === d.to)
  const face = (id: string) => avatarOf(avatars.data, id, Math.max(0, space.members.findIndex((m) => m.id === id)), space.members.find((m) => m.id === id)?.gender)
  const name = partner?.displayName ?? ''
  const headline = d.auto
    ? t('Silence means yes!')
    : d.answer === 'yes'
      ? t('{name} said LET’S GO! 🥳', { name })
      : d.answer === 'no'
        ? t('{name} said NOOOOOO 🙅', { name })
        : d.answer === 'maybe'
          ? t('{name} said maybe later 🤔', { name })
          : t('{name}: how about {idea}? 💡', { name, idea: d.counter ?? '' })

  function done() {
    const all = new Set(seen)
    all.add(keyOf(next))
    writeSeen(all)
    setSeen(all)
  }
  async function beg(el: Element) {
    if (await run(() => api.updateItem(next.id, { ...d, answer: null, reason: '', counter: '', answeredAt: null, thinkingAt: null, begs: (d.begs ?? 0) + 1 }))) {
      celebrate(['🥺', '🙏', '💕'], el, 12)
      done()
    }
  }

  return createPortal(
    <div className="sheet-backdrop ask-popup-backdrop" role="dialog" aria-modal="true" aria-label={headline}>
      <div className={`ask-popup a-${ans.value}`}>
        <AvatarScene
          key={keyOf(next)}
          left={face(space.me)}
          right={face(d.to)}
          action={ans.value}
          speech={{ side: 'right', text: d.auto ? t('…(silence) = YES 🤭') : t(ans.speech) }}
        />
        <p className="eyebrow">
          {d.emoji} {d.title}
        </p>
        <h2>{headline}</h2>
        {d.reason && <p className="muted">“{d.reason}”</p>}
        {d.then && d.answer === 'yes' && <p className="ask-then-line">🍽️ {t('Added to Plan to eat:')} {planLine(d.then.data)}</p>}
        <div className="ask-popup-actions">
          {d.answer === 'no' && (d.begs ?? 0) < MAX_BEGS && (
            <button className="button primary" onClick={(e) => beg(e.currentTarget)} disabled={busy}>
              🥺 {t('Puppy eyes')}
            </button>
          )}
          <button
            className={d.answer === 'no' ? 'button' : 'button primary'}
            onClick={() => {
              done()
              if (d.answer === 'yes') celebrate(['🎉', '🥳', '✨'], null, 24)
            }}
          >
            {d.answer === 'yes' ? t('Yay!') : d.answer === 'no' ? t('Okay… 😢') : t('OK')}
          </button>
          <button
            className="link-button small"
            onClick={() => {
              done()
              goTo('asks')
            }}
          >
            {t('See all requests')}
          </button>
        </div>
      </div>
    </div>,
    popupSlot('ask-result'),
  )
}
