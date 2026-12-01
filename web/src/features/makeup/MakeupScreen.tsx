import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { formatLongDate, timeAgo, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { celebrate, haptic } from '../../lib/motion'
import { fullNameOf, type Item, type NudgeData, type Space } from '../../lib/types'
import {
  BREATHER_MS, bothReady, FEELINGS, followUpDue, learnings, NEEDS, openTalk, PEACE, PROMPTS, RULES, toneHint,
  type MakeupData, type MakeupMsgData,
} from './makeupLogic'

/** Had a fight? Say sorry in one tap, or open a calm, private talk to work it out together. */
export function MakeupScreen({ space }: { space: Space }) {
  const talks = useItems<MakeupData>('makeup')
  const msgs = useItems<MakeupMsgData>('makeup_msg')
  const [reading, setReading] = useState<Item<MakeupData> | null>(null)
  const open = openTalk(talks.data)
  const reload = () => {
    talks.reload()
    msgs.reload()
  }

  // Both phones celebrate when the talk turns into "made up".
  const wasOpen = useRef<string | null>(null)
  useEffect(() => {
    if (!talks.data) return
    const nowOpen = open?.id ?? null
    if (wasOpen.current && !nowOpen) {
      const done = talks.data.find((x) => x.id === wasOpen.current)
      if (done?.data.status === 'resolved') celebrate(['💋', '💕', '😘', '🫶', '✨'], null, 40)
    }
    wasOpen.current = nowOpen
  }, [talks.data, open?.id])

  if (!talks.data || !msgs.data) return <p className="muted loading-note">{talks.error || msgs.error || t('Loading…')}</p>
  if (open) return <TalkRoom space={space} talk={open} msgs={msgs.data} onChanged={reload} />
  if (reading) return <TalkRoom space={space} talk={reading} msgs={msgs.data} onChanged={reload} onBack={() => setReading(null)} />
  return <MakeupHome space={space} talks={talks.data} past={[...talks.data].reverse().filter((x) => x.data.status === 'resolved')} onChanged={reload} onRead={setReading} />
}

function nameOf(space: Space, id: string) {
  return id === space.me ? t('Me') : (fullNameOf(space.members.find((m) => m.id === id)))
}

function MakeupHome(props: { space: Space; talks: Item<MakeupData>[]; past: Item<MakeupData>[]; onChanged: () => void; onRead: (t: Item<MakeupData>) => void }) {
  const { space } = props
  const partner = space.members.find((m) => m.id !== space.me)
  const [starting, setStarting] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const closeStart = useCallback(() => setStarting(false), [])
  const { busy, error, run } = useSubmit()

  async function offer(text: string, el: Element) {
    if (!partner) return
    if (await run(() => api.addItem<NudgeData>('nudge', { text: t(text), to: partner.id }))) {
      celebrate([text.split(' ')[0]], el, 10)
      setSent(text)
      setTimeout(() => setSent(null), 1800)
    }
  }

  const due = followUpDue(props.talks, space.me)
  const lastDone = props.past[0]
  // My partner said they're still hurt (within a week of making up): a nudge to reach out.
  const partnerStill =
    !!partner && lastDone?.data.checkIn?.[partner.id] === 'still' && Date.now() - new Date(lastDone.data.resolvedAt ?? lastDone.createdAt).getTime() < 7 * 24 * 3_600_000
  const learned = learnings(props.talks)

  async function checkIn(answer: 'good' | 'still', el: Element) {
    if (!due) return
    if (await run(() => api.updateItem<MakeupData>(due.id, { ...due.data, checkIn: { ...due.data.checkIn, [space.me]: answer } }))) {
      if (answer === 'good') celebrate(['💕', '🫶', '✨'], el, 16)
      props.onChanged()
    }
  }

  return (
    <div className="stack makeup">
      {due && (
        <section className="card makeup-followup">
          <p className="eyebrow">🕊️ {t('A day later')}</p>
          <h2>{t('Are we okay now?')}</h2>
          <p className="muted small">{due.data.topic ? t('After “{topic}”', { topic: due.data.topic }) : t('After our last talk')}</p>
          <div className="row">
            <button className="button primary" onClick={(e) => checkIn('good', e.currentTarget)} disabled={busy}>
              💕 {t('We’re good')}
            </button>
            <button className="button" onClick={(e) => checkIn('still', e.currentTarget)} disabled={busy}>
              🌧️ {t('Still a bit hurt')}
            </button>
          </div>
        </section>
      )}
      {partnerStill && partner && (
        <section className="card makeup-followup">
          <p>{t('{name} is still a bit hurt. Maybe a hug and a gentle talk? 🤗', { name: fullNameOf(partner) })}</p>
          <div className="row">
            <button className="button primary" onClick={(e) => offer('🤗 I’m sorry', e.currentTarget)} disabled={busy}>
              🤗 {t('Send a hug')}
            </button>
            <button className="button" onClick={() => setStarting(true)} disabled={busy}>
              💬 {t('Talk again')}
            </button>
          </div>
        </section>
      )}
      <section className="card hero makeup-hero">
        <span className="sos-banner">🚨 {t('Emergency use only')}</span>
        <span className="makeup-lips" aria-hidden>
          💋
        </span>
        <h2>{t('Kiss & make up')}</h2>
        <p className="muted">{t('Every couple fights. What matters is finding your way back to each other.')}</p>
        <button className="button primary" onClick={() => setStarting(true)} disabled={!partner}>
          💬 {t('Start a make-up talk')}
        </button>
        <p className="muted small">{t('For when we are fighting or hurt. A calm, private space just for this, away from your everyday chat.')}</p>
      </section>

      {partner && (
        <section className="card">
          <h2>{t('Send a peace offering')}</h2>
          <p className="muted small">{t('{name} gets it as a notification right away.', { name: fullNameOf(partner) })}</p>
          <div className="peace-grid">
            {PEACE.map((p) => (
              <button key={p} className={sent === p ? 'peace done' : 'peace'} onClick={(e) => offer(p, e.currentTarget)} disabled={busy}>
                {sent === p ? `✓ ${t('Sent')}` : t(p)}
              </button>
            ))}
          </div>
          {error && <p className="error">{error}</p>}
        </section>
      )}

      {learned.length > 0 && (
        <section className="card">
          <h2>💡 {t('What we’ve learned')}</h2>
          <ul className="list learned-list">
            {learned.map((l) => (
              <li key={l.at}>
                <p>🤝 {l.text}</p>
                <span className="muted small">{formatLongDate(todayISO(new Date(l.at)))}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {props.past.length > 0 && (
        <section className="card">
          <h2>{t('Our past talks')}</h2>
          <ul className="list">
            {props.past.map((x) => (
              <li key={x.id}>
                <button className="row-button" onClick={() => props.onRead(x)}>
                  <div>
                    <p>
                      💕 {x.data.topic || t('A talk')} <span className="muted small">· {formatLongDate(todayISO(new Date(x.data.resolvedAt ?? x.createdAt)))}</span>
                    </p>
                    {x.data.agreement && <p className="muted small">🤝 {x.data.agreement}</p>}
                    {x.data.checkIn && (
                      <p className="muted small">
                        {Object.entries(x.data.checkIn)
                          .map(([id, a]) => `${nameOf(space, id)} ${a === 'good' ? '💕' : '🌧️'}`)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                  <span className="chevron" aria-hidden>
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {starting && <StartSheet space={space} onClose={closeStart} onStarted={props.onChanged} />}
    </div>
  )
}

function Chips(props: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="chips">
      {props.options.map((o) => {
        const on = props.value.includes(o)
        return (
          <button
            key={o}
            type="button"
            className={on ? 'chip selected' : 'chip'}
            aria-pressed={on}
            onClick={() => props.onChange(on ? props.value.filter((x) => x !== o) : [...props.value, o])}
          >
            {t(o)}
          </button>
        )
      })}
    </div>
  )
}

function StartSheet({ space, onClose, onStarted }: { space: Space; onClose: () => void; onStarted: () => void }) {
  const [topic, setTopic] = useState('')
  const [feelings, setFeelings] = useState<string[]>([])
  const [needs, setNeeds] = useState<string[]>([])
  const { busy, error, run } = useSubmit()

  async function start(e: FormEvent) {
    e.preventDefault()
    const data: MakeupData = {
      topic: topic.trim(),
      feelings: { [space.me]: feelings },
      needs: { [space.me]: needs },
      status: 'open',
      ready: [],
      pauseUntil: null,
      agreement: '',
      resolvedAt: null,
    }
    if (await run(() => api.addItem('makeup', data))) {
      onStarted()
      onClose()
    }
  }

  return (
    <Sheet title={t('Start a make-up talk')} onClose={onClose}>
      <form className="form" onSubmit={start}>
        <Field label={t('What is it about? (optional)')} value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={80} placeholder={t('Last night')} />
        <div className="field">
          <span className="field-label">{t('Right now I feel…')}</span>
          <Chips options={FEELINGS} value={feelings} onChange={setFeelings} />
        </div>
        <div className="field">
          <span className="field-label">{t('What I need…')}</span>
          <Chips options={NEEDS} value={needs} onChange={setNeeds} />
        </div>
        {error && <p className="error">{error}</p>}
        <button className="button primary" disabled={busy}>
          {busy ? t('Starting…') : `💬 ${t('Open our talk')}`}
        </button>
      </form>
    </Sheet>
  )
}

function TalkRoom(props: { space: Space; talk: Item<MakeupData>; msgs: Item<MakeupMsgData>[]; onChanged: () => void; onBack?: () => void }) {
  const { space, talk } = props
  const d = talk.data
  const readOnly = d.status === 'resolved'
  const partner = space.members.find((m) => m.id !== space.me)
  const list = props.msgs.filter((m) => m.data.talkId === talk.id)
  const [text, setText] = useState('')
  const [style, setStyle] = useState<MakeupMsgData['style']>('msg')
  const [sharing, setSharing] = useState(false)
  const [agreeing, setAgreeing] = useState(false)
  const [now, setNow] = useState(Date.now())
  const { busy, error, run } = useSubmit()
  const bottom = useRef<HTMLDivElement>(null)
  const hint = toneHint(text)
  const paused = !!d.pauseUntil && new Date(d.pauseUntil).getTime() > now
  const iReady = d.ready.includes(space.me)
  const both = bothReady(d, space.members.map((m) => m.id))

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [list.length])
  useEffect(() => {
    if (!paused) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [paused])
  // Both pressed "ready": ask what we agreed (either of us can write it).
  useEffect(() => {
    if (both && !readOnly) setAgreeing(true)
  }, [both, readOnly])

  /** Saves a change to the talk; resolves true when it worked (so sheets only close then). */
  const update = async (patch: Partial<MakeupData>) => {
    const ok = await run(() => api.updateItem(talk.id, { ...d, ...patch }))
    props.onChanged()
    return ok
  }

  async function send(e?: FormEvent) {
    e?.preventDefault()
    const body = text.trim()
    if (!body || paused) return
    if (await run(() => api.addItem<MakeupMsgData>('makeup_msg', { talkId: talk.id, text: body, style }))) {
      setText('')
      setStyle('msg')
      props.onChanged()
    }
  }

  function toggleReady(el: Element) {
    haptic(15)
    if (!iReady) celebrate(['💋'], el, 8)
    update({ ready: iReady ? d.ready.filter((x) => x !== space.me) : [...d.ready, space.me] })
  }

  const myFeelings = d.feelings[space.me] ?? []
  return (
    <div className={readOnly ? 'talk read-only' : 'talk'}>
      {props.onBack && (
        <button className="back-link" onClick={props.onBack}>
          ‹ {t('Back')}
        </button>
      )}
      <section className="card talk-head">
        <p className="eyebrow">{readOnly ? t('We made up 💕') : `🚨 ${t('Emergency make-up talk')}`}</p>
        <h2>{d.topic || t('Let’s talk it through')}</h2>
        <p className="muted small">
          {t('Started by {name}', { name: nameOf(space, talk.owner) })} · {timeAgo(talk.createdAt)}
        </p>
        <div className="talk-people">
          {space.members.map((m) => (
            <div key={m.id} className="talk-person">
              <strong>{nameOf(space, m.id)}</strong>
              <span className="talk-tags">
                {(d.feelings[m.id] ?? []).map((f) => (
                  <span key={f} className="tag feel">
                    {t(f)}
                  </span>
                ))}
                {(d.needs[m.id] ?? []).map((n) => (
                  <span key={n} className="tag need">
                    {t(n)}
                  </span>
                ))}
                {!(d.feelings[m.id]?.length || d.needs[m.id]?.length) && <span className="muted small">{t('Not shared yet')}</span>}
              </span>
              {m.id === space.me && !readOnly && (
                <button className="link-button" onClick={() => setSharing(true)}>
                  {myFeelings.length ? t('Change') : t('Share how I feel')}
                </button>
              )}
            </div>
          ))}
        </div>
        {readOnly && d.agreement && <p className="talk-agreement">🤝 {d.agreement}</p>}
        {!readOnly && (
          <details className="talk-rules">
            <summary>🤍 {t('Our ground rules')}</summary>
            <ul>
              {RULES.map((r) => (
                <li key={r}>{t(r)}</li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <div className="talk-log">
        {list.length === 0 && !readOnly && <p className="talk-empty">{t('Take a breath. Start with how you feel, not what they did.')}</p>}
        {list.map((m) => (
          <div key={m.id} className={m.owner === space.me ? 'talk-msg mine' : 'talk-msg'}>
            <div className={`talk-bubble ${m.data.style}`}>
              {m.data.style !== 'msg' && (
                <span className="talk-style">{m.data.style === 'feel' ? `💭 ${t('I feel')}` : m.data.style === 'need' ? `🙏 ${t('I need')}` : `🤍 ${t('Sorry')}`}</span>
              )}
              <p>{m.data.text}</p>
              <span className="bubble-time">{timeAgo(m.createdAt)}</span>
            </div>
          </div>
        ))}
        <div ref={bottom} />
      </div>

      {!readOnly && (
        <div className="talk-dock">
          {paused ? (
            <Breather until={d.pauseUntil!} now={now} onResume={() => update({ pauseUntil: null })} />
          ) : (
            <>
              <div className="talk-prompts">
                {PROMPTS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className={style === p.style && text ? 'chip selected' : 'chip'}
                    onClick={() => {
                      setText(t(p.text))
                      setStyle(p.style)
                    }}
                  >
                    {t(p.label)}
                  </button>
                ))}
              </div>
              {hint && (
                <p className="tone-hint">
                  🌿 {hint === 'caps' ? t('That reads like shouting. Maybe say it softly?') : t('Try “I feel…” instead of blaming. It helps them hear you.')}
                </p>
              )}
              <form className="talk-composer" onSubmit={send}>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={1}
                  placeholder={t('Say it kindly…')}
                  aria-label={t('Say it kindly…')}
                  maxLength={2000}
                />
                <button className="composer-send" disabled={busy || !text.trim()} aria-label={t('Send')}>
                  ↑
                </button>
              </form>
              <div className="talk-actions">
                <button className="button small" onClick={() => update({ pauseUntil: new Date(Date.now() + BREATHER_MS).toISOString() })} disabled={busy}>
                  🧊 {t('Take a breather')}
                </button>
                <button className={iReady ? 'button small ready' : 'button primary small'} onClick={(e) => toggleReady(e.currentTarget)} disabled={busy}>
                  {iReady
                    ? `💋 ${t('Ready')} · ${partner && d.ready.includes(partner.id) ? '' : t('waiting for {name}', { name: fullNameOf(partner) })}`
                    : `💋 ${t('Ready to make up')}`}
                </button>
              </div>
              {partner && d.ready.includes(partner.id) && !iReady && <p className="talk-nudge">💋 {t('{name} is ready to make up', { name: fullNameOf(partner) })}</p>}
            </>
          )}
          {error && <p className="error">{error}</p>}
        </div>
      )}

      {sharing && (
        <FeelSheet
          feelings={myFeelings}
          needs={d.needs[space.me] ?? []}
          onClose={() => setSharing(false)}
          onSave={(f, n) => update({ feelings: { ...d.feelings, [space.me]: f }, needs: { ...d.needs, [space.me]: n } }).then((ok) => ok && setSharing(false))}
          busy={busy}
          error={error}
        />
      )}
      {agreeing && !readOnly && (
        <AgreeSheet
          onClose={() => setAgreeing(false)}
          onDone={(agreement) => update({ status: 'resolved', agreement, resolvedAt: new Date().toISOString(), pauseUntil: null })}
          busy={busy}
          error={error}
        />
      )}
    </div>
  )
}

function FeelSheet(props: { feelings: string[]; needs: string[]; onClose: () => void; onSave: (f: string[], n: string[]) => void; busy: boolean; error: string | null }) {
  const [f, setF] = useState(props.feelings)
  const [n, setN] = useState(props.needs)
  return (
    <Sheet title={t('Share how I feel')} onClose={props.onClose}>
      <div className="form">
        <div className="field">
          <span className="field-label">{t('Right now I feel…')}</span>
          <Chips options={FEELINGS} value={f} onChange={setF} />
        </div>
        <div className="field">
          <span className="field-label">{t('What I need…')}</span>
          <Chips options={NEEDS} value={n} onChange={setN} />
        </div>
        {props.error && <p className="error">{props.error}</p>}
        <button className="button primary" onClick={() => props.onSave(f, n)} disabled={props.busy}>
          {props.busy ? t('Saving…') : t('Save')}
        </button>
      </div>
    </Sheet>
  )
}

function AgreeSheet({ onClose, onDone, busy, error }: { onClose: () => void; onDone: (agreement: string) => void; busy: boolean; error: string | null }) {
  const [agreement, setAgreement] = useState('')
  return (
    <Sheet title={t('You’re both ready 💋')} onClose={onClose}>
      <div className="form">
        <p className="muted">{t('Before you kiss and make up: what will you both do next time?')}</p>
        <Field label={t('What we agreed (optional)')} value={agreement} onChange={(e) => setAgreement(e.target.value)} maxLength={200} placeholder={t('Text when running late')} />
        {error && <p className="error">{error}</p>}
        <button className="button primary big" onClick={() => onDone(agreement.trim())} disabled={busy}>
          💋 {t('We made up!')}
        </button>
      </div>
    </Sheet>
  )
}

/** A short break: breathe in, breathe out, back when the timer ends (or when either of us is ready). */
function Breather({ until, now, onResume }: { until: string; now: number; onResume: () => void }) {
  const left = Math.max(0, new Date(until).getTime() - now)
  const mins = Math.floor(left / 60_000)
  const secs = Math.floor((left % 60_000) / 1000)
  const inhale = Math.floor(now / 4000) % 2 === 0
  return (
    <div className="breather">
      <div className={inhale ? 'breath in' : 'breath out'} aria-hidden />
      <p className="breath-word">{inhale ? t('Breathe in…') : t('Breathe out…')}</p>
      <p className="muted small">
        {t('Taking a breather · back in {time}', { time: `${mins}:${String(secs).padStart(2, '0')}` })}
      </p>
      <button className="button small" onClick={onResume}>
        {t('I’m ready to continue')}
      </button>
    </div>
  )
}
