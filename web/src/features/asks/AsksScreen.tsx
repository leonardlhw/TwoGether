import { removeWithUndo } from '../../lib/toast'
import { useState } from 'react'
import { takeIntent } from '../../lib/intent'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { timeAgo, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import type { Item, Space } from '../../lib/types'
import { avatarOf, type AvatarData } from '../avatar/avatarLogic'
import { AvatarScene } from '../avatar/AvatarScene'
import { ActionPicker, emptyDraft, fromThens, IDEA_PRESETS, ThenLines, toThens, type ActionDraft, type ActionId } from './askActions'
import { ANSWERS, answerOf, ASK_IDEAS, MAX_BEGS, monthScore, thensOf, waitingForMe, type Answer, type AskData } from './askLogic'

const SILENCE = [0, 15, 30, 60]

/** "Can I…?": ask, and your partner says LET'S GO or NOOOOO, with your avatars acting it out. */
export function AsksScreen({ space }: { space: Space }) {
  const asks = useItems<AskData>('ask')
  const avatars = useItems<AvatarData>('avatar')
  // Opened from the ＋ on Us: straight to asking.
  const [asking, setAsking] = useState(() => takeIntent('add-ask'))
  const partner = space.members.find((m) => m.id !== space.me)
  const list = [...(asks.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const forMe = waitingForMe(list, space.me)
  const mine = list.filter((a) => a.owner === space.me)
  const answeredByMe = list.filter((a) => a.data.to === space.me && a.data.answer)
  // Each person keeps the same look on every card (their avatar, or a default by gender / order).
  const face = (id: string, _slot?: number) =>
    avatarOf(avatars.data, id, Math.max(0, space.members.findIndex((m) => m.id === id)), space.members.find((m) => m.id === id)?.gender)
  const nameOf = (id: string) => (id === space.me ? t('Me') : (space.members.find((m) => m.id === id)?.displayName ?? ''))
  const month = todayISO().slice(0, 7)

  // One stage for the whole screen: me on the left, my partner on the right. Answering, replaying an
  // answer or begging makes our avatars act it out up here.
  const [stage, setStage] = useState<{ action: string | null; speech?: { side: 'left' | 'right'; text: string }; play: number }>({ action: null, play: 0 })
  const act = (action: string | null, side: 'left' | 'right', text: string) => setStage((s) => ({ action, speech: { side, text }, play: s.play + 1 }))
  const idleSpeech = forMe.length ? { side: 'right' as const, text: t('Pleeease? 🥺') } : undefined

  return (
    <div className="stack asks">
      <section className="card asks-hero">
        {partner && (
          <div className="asks-stage">
            <AvatarScene left={face(space.me)} right={face(partner.id)} action={stage.action} play={stage.play} speech={stage.speech ?? idleSpeech} small />
          </div>
        )}
        <div className="asks-head">
          <h2>🙋 {t('Can I?')}</h2>
          <button className="button primary small" onClick={() => setAsking(true)} disabled={!partner}>
            ✋ {t('Ask something')}
          </button>
        </div>
      </section>
      {!partner && <p className="muted small">{t('Your partner has not joined yet.')}</p>}
      {partner && forMe.length === 0 && mine.length === 0 && (
        <p className="muted small asks-intro">{t('Ask {name}, and see if it’s LET’S GO or NOOOOO', { name: partner.displayName })}</p>
      )}

      {forMe.length > 0 && (
        <section className="stack">
          <h2 className="section-title">📩 {forMe.length === 1 ? t('1 request for you') : t('{n} requests for you', { n: forMe.length })}</h2>
          {forMe.map((a) => (
            <AnswerCard key={a.id} ask={a} askerName={nameOf(a.owner)} onAct={act} onDone={asks.reload} />
          ))}
        </section>
      )}

      {mine.length > 0 && (
        <section className="stack">
          <h2 className="section-title">✋ {t('My requests')}</h2>
          {mine.slice(0, 15).map((a) => (
            <MyAskCard key={a.id} ask={a} theirName={nameOf(a.data.to)} onAct={act} onDone={asks.reload} />
          ))}
        </section>
      )}

      {answeredByMe.length > 0 && (
        <section className="card">
          <h2>🗂️ {t('I answered')}</h2>
          <ul className="list ask-history">
            {answeredByMe.slice(0, 10).map((a) => (
              <li key={a.id}>
                <span>
                  {a.data.emoji} {a.data.title}
                </span>
                <span className="muted small">
                  {answerOf(a.data.answer)?.emoji} {a.data.auto ? t('silence = yes') : t(answerOf(a.data.answer)?.label ?? '')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {list.some((a) => a.data.answer) && (
        <section className="card">
          <h2>🏆 {t('This month')}</h2>
          <div className="ask-scores">
            {space.members.map((m) => {
              const s = monthScore(list, m.id, month)
              return (
                <div key={m.id} className="ask-score">
                  <strong>{nameOf(m.id)}</strong>
                  <span>
                    🥳 {s.yes} · 🙅 {s.no}
                    {s.other ? ` · 🤔 ${s.other}` : ''}
                  </span>
                  {s.title && <span className="tag">{t(s.title)}</span>}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {asking && partner && <AskSheet me={space.me} to={partner.id} toName={partner.displayName} onClose={() => setAsking(false)} onDone={asks.reload} />}
    </div>
  )
}

function AskSheet({ me, to, toName, item, onClose, onDone }: { me: string; to: string; toName: string; item?: Item<AskData>; onClose: () => void; onDone: () => void }) {
  const d0 = item?.data
  const [emoji, setEmoji] = useState(d0?.emoji ?? '🙋')
  const [title, setTitle] = useState(d0?.title ?? '')
  const [note, setNote] = useState(d0?.note ?? '')
  // Editing: keep its "silence means yes" deadline unless I pick a new one.
  const [silence, setSilence] = useState(d0?.silenceYesAt ? -1 : 0)
  // "If yes, also…" (optional): what a YES adds to the rest of the app.
  const [start] = useState(() => (d0 ? fromThens(thensOf(d0), d0.title) : { picked: [] as ActionId[], draft: emptyDraft() }))
  const [picked, setPicked] = useState<ActionId[]>(start.picked)
  const [draft, setDraft] = useState<ActionDraft>(start.draft)
  const { busy, error, run, setError } = useSubmit()

  async function send(el: Element) {
    if (!title.trim()) return setError(t('What do you want to ask?'))
    if (picked.includes('food') && !draft.food.what.trim() && !draft.food.where.trim()) return setError(t('What would you like to eat?'))
    if (picked.includes('food') && draft.food.when === 'date' && !draft.food.picked) return setError(t('Pick a day.'))
    if (picked.includes('money') && !(Number(draft.amount.replace(/[^0-9.]/g, '')) > 0)) return setError(t('How much is it?'))
    const data: AskData = {
      ...d0,
      title: title.trim(),
      emoji,
      to,
      answer: null,
      begs: d0?.begs ?? 0,
      note: note.trim() || undefined,
      silenceYesAt: silence === -1 ? (d0?.silenceYesAt ?? null) : silence ? new Date(Date.now() + silence * 60_000).toISOString() : null,
      then: null,
      thens: picked.length ? toThens(picked, draft, me, to, title.trim()) : null,
    }
    if (await run(() => (item ? api.updateItem(item.id, data) : api.addItem('ask', data)))) {
      celebrate(['🙋', '🤞', '✨'], el, 14)
      onDone()
      onClose()
    }
  }

  return (
    <Sheet title={item ? `✏️ ${t('Edit request')}` : `✋ ${t('Ask something')}`} onClose={onClose}>
      <div className="form">
        <div className="chips ask-ideas">
          {ASK_IDEAS.map((i) => (
            <button
              key={i.title}
              type="button"
              className={title === t(i.title) ? 'chip selected' : 'chip'}
              onClick={() => {
                setEmoji(i.emoji)
                setTitle(t(i.title))
                // Ready-made "if yes" actions for this idea (they can untick any).
                const base = emptyDraft(t(i.title).replace(/[?？]$/, ''))
                if (i.food) {
                  setPicked(['food'])
                  setDraft({ ...base, food: { ...base.food, what: t(i.food.what), slot: i.food.slot } })
                } else if (IDEA_PRESETS[i.title]) {
                  setPicked(IDEA_PRESETS[i.title].actions)
                  setDraft(IDEA_PRESETS[i.title].draft(base))
                } else {
                  setPicked([])
                  setDraft(base)
                }
              }}
            >
              {i.emoji} {t(i.title)}
            </button>
          ))}
        </div>
        <Field label={t('Can I…')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={t('Nasi lemak for dinner?')} />
        <Field label={t('Why? (optional)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder={t('I’ve been craving it all day 🥺')} />
        <ActionPicker picked={picked} onPick={setPicked} draft={draft} onDraft={setDraft} partnerName={toName} askTitle={title} />
        <div className="field">
          <span className="field-label">🤭 {t('Silence means yes')}</span>
          <div className="chips">
            {silence === -1 && (
              <button type="button" className="chip selected" aria-pressed>
                ⏳ {t('Keep the time')}
              </button>
            )}
            {SILENCE.map((m) => (
              <button key={m} type="button" className={silence === m ? 'chip selected' : 'chip'} aria-pressed={silence === m} onClick={() => setSilence(m)}>
                {m ? t('after {n} min', { n: m }) : t('Off')}
              </button>
            ))}
          </div>
          <p className="field-hint">{t('If they don’t answer in time, it’s a YES.')}</p>
        </div>
        {error && <p className="error">{error}</p>}
        <button className="button primary" onClick={(e) => send(e.currentTarget)} disabled={busy}>
          {busy ? t('Sending…') : item ? `✓ ${t('Save changes')}` : `🙋 ${t('Ask')}`}
        </button>
      </div>
    </Sheet>
  )
}

/** A request for me: answer it (reason optional; "How about…" needs the other idea). */
type Act = (action: string | null, side: 'left' | 'right', text: string) => void

function AnswerCard(props: { ask: Item<AskData>; askerName: string; onAct: Act; onDone: () => void }) {
  const { ask } = props
  const [picked, setPicked] = useState<Answer | null>(null)
  const [reason, setReason] = useState('')
  const [counter, setCounter] = useState('')
  const { busy, error, run, setError } = useSubmit()
  const d = ask.data

  async function answer(a: Answer, el: Element) {
    if (a === 'counter' && !counter.trim()) return setError(t('What would you suggest?'))
    const data: AskData = { ...d, answer: a, reason: reason.trim(), counter: a === 'counter' ? counter.trim() : '', answeredAt: new Date().toISOString(), auto: false }
    if (await run(() => api.updateItem(ask.id, data))) {
      props.onAct(a, 'left', t(answerOf(a)!.speech))
      celebrate(a === 'yes' ? ['🥳', '🎉', '✅'] : a === 'no' ? ['🙅', '❌', '💢'] : ['🤔', '💡'], el, a === 'yes' ? 24 : 14)
      props.onDone()
    }
  }

  return (
    <article className="card ask-card incoming">
      <p className="eyebrow">
        {t('{name} asks', { name: props.askerName })} · {timeAgo(ask.createdAt)}
        {d.begs ? ` · 🥺×${d.begs}` : ''}
      </p>
      <h3 className="ask-title">
        {d.emoji} {d.title}
      </h3>
      {d.note && <p className="muted">“{d.note}”</p>}
      <ThenLines d={d} title={t('A YES also adds:')} names={{ me: '', them: t('me') }} />
      {d.silenceYesAt && <SilenceCountdown until={d.silenceYesAt} />}
      <div className="ask-answers">
        {ANSWERS.map((a) => (
          <button
            key={a.value}
            type="button"
            className={['ask-answer', `a-${a.value}`, picked === a.value && 'on'].filter(Boolean).join(' ')}
            onClick={(e) => {
              if (picked === a.value && a.value !== 'counter') return answer(a.value, e.currentTarget)
              setPicked(a.value)
              props.onAct(a.value, 'left', t(a.speech)) // my avatar acts it out on the stage
            }}
            disabled={busy}
          >
            <span aria-hidden>{a.emoji}</span> {t(a.label)}
          </button>
        ))}
      </div>
      {picked && (
        <div className="ask-confirm">
          {picked === 'counter' && <Field label={t('How about…')} value={counter} onChange={(e) => setCounter(e.target.value)} maxLength={60} placeholder={t('Chicken rice instead')} autoFocus />}
          <Field label={t('Reason (optional)')} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={140} placeholder={picked === 'no' ? t('We had it yesterday 😤') : ''} />
          <button className={`button primary a-${picked}`} onClick={(e) => answer(picked, e.currentTarget)} disabled={busy}>
            {busy ? t('Sending…') : `${answerOf(picked)!.emoji} ${t('Send: {answer}', { answer: t(answerOf(picked)!.label) })}`}
          </button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </article>
  )
}

/** Something I asked: waiting, or their answer acted out by the avatars. After a NO: puppy eyes. */
function MyAskCard(props: { ask: Item<AskData>; theirName: string; onAct: Act; onDone: () => void }) {
  const { ask } = props
  const [editing, setEditing] = useState(false)
  const d = ask.data
  const a = answerOf(d.answer)
  /** Their answer, replayed by their avatar on the stage. */
  const replay = () => a && props.onAct(a.value, 'right', d.auto ? t('…(silence) = YES 🤭') : t(a.speech))
  const { busy, run } = useSubmit()

  async function beg(el: Element) {
    if (await run(() => api.updateItem(ask.id, { ...d, answer: null, reason: '', counter: '', answeredAt: null, thinkingAt: null, begs: (d.begs ?? 0) + 1 }))) {
      props.onAct(null, 'left', t('Pleeease? 🥺'))
      celebrate(['🥺', '🙏', '💕'], el, 12)
      props.onDone()
    }
  }
  async function remove() {
    await removeWithUndo(ask, `${d.emoji} ${d.title}`, props.onDone)
  }

  return (
    <article className={a ? `card ask-card answered a-${a.value}` : 'card ask-card'} onClick={replay}>
      <h3 className="ask-title">
        {d.emoji} {d.title}
      </h3>
      {!a ? (
        <p className="muted small">
          {d.thinkingAt ? `🤔 ${t('{name} is thinking about it…', { name: props.theirName })}` : `⏳ ${t('Waiting for {name}…', { name: props.theirName })}`}
          {d.begs ? ` · 🥺×${d.begs}` : ''}
        </p>
      ) : (
        <p className="ask-result">
          <strong>
            {a.emoji} {d.auto ? t('Silence means yes!') : d.answer === 'counter' ? t('How about {idea}?', { idea: d.counter ?? '' }) : t(a.label)}
          </strong>
          {d.reason && <span className="muted"> · “{d.reason}”</span>}
        </p>
      )}
      <ThenLines d={d} title={d.thenItemIds?.length || d.thenItemId ? t('Added for you:') : t('If yes, this gets added:')} names={{ me: '', them: props.theirName }} />
      {d.silenceYesAt && !a && <SilenceCountdown until={d.silenceYesAt} />}
      <div className="row">
        {!a && (
          <button
            className="button small"
            onClick={(e) => {
              e.stopPropagation()
              setEditing(true)
            }}
          >
            ✏️ {t('Edit')}
          </button>
        )}
        {d.answer === 'no' &&
          ((d.begs ?? 0) < MAX_BEGS ? (
            <button
              className="button small primary"
              onClick={(e) => {
                e.stopPropagation()
                void beg(e.currentTarget)
              }}
              disabled={busy}
            >
              🥺 {t('Puppy eyes')} ({MAX_BEGS - (d.begs ?? 0)})
            </button>
          ) : (
            <span className="muted small">😤 {t('Fine, I give up…')}</span>
          ))}
        <button
          className="link-button small"
          onClick={(e) => {
            e.stopPropagation()
            void remove()
          }}
          disabled={busy}
        >
          {t('Remove')}
        </button>
      </div>
      {editing && <AskSheet me={ask.owner} to={d.to} toName={props.theirName} item={ask} onClose={() => setEditing(false)} onDone={props.onDone} />}
    </article>
  )
}

function SilenceCountdown({ until }: { until: string }) {
  const left = Math.max(0, Math.round((new Date(until).getTime() - Date.now()) / 60_000))
  return <p className="small ask-silence">🤭 {left > 0 ? t('Silence means yes in {n} min', { n: left }) : t('Silence means yes… any second now')}</p>
}

