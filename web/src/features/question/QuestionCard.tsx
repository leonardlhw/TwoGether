import { useState, type FormEvent } from 'react'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { formatDate, todayISO } from '../../lib/dates'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { celebrate } from '../../lib/motion'
import type { Item, ISODate, Space } from '../../lib/types'
import type { Tab } from '../Shell'
import { answeredDays, answersFor, questionFor, type AnswerData } from './questionLogic'

/** One question a day. Answer it, and when you've both answered, the cards flip to show each other's. */
export function QuestionCard({ space, day = todayISO(), goTo, compact }: { space: Space; day?: ISODate; goTo?: (tab: Tab) => void; compact?: boolean }) {
  const answers = useItems<AnswerData>('answer')
  const partner = space.members.find((m) => m.id !== space.me)
  const question = questionFor(day)
  const all = answers.data ?? []
  const mine = answersFor(all, day, space.me)
  const theirs = partner ? answersFor(all, day, partner.id) : null
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(false)
  const { busy, error, run } = useSubmit()
  const both = !!mine && !!theirs

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    const data: AnswerData = { day, question, text: text.trim() }
    if (await run(() => (mine ? api.updateItem(mine.id, data) : api.addItem('answer', data)))) {
      if (theirs && !mine) celebrate(['💬', '💕', '✨'], null, 24)
      setEditing(false)
      setText('')
      answers.reload()
    }
  }

  const writing = !mine || editing
  return (
    <section className={both ? 'card question-card revealed' : 'card question-card'}>
      <div className="card-head">
        <p className="eyebrow">💬 {day === todayISO() ? t('Question of the day') : formatDate(day)}</p>
        {goTo && compact && (
          <button className="link-button" onClick={() => goTo('questions')}>
            {t('All answers')} ›
          </button>
        )}
      </div>
      <h2 className="question-text">{t(question)}</h2>
      {writing ? (
        <form className="form question-form" onSubmit={save}>
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={300} rows={2} placeholder={t('Your answer…')} aria-label={t('Your answer…')} />
          <button className="button primary small" disabled={busy || !text.trim()}>
            {mine ? t('Save') : t('Answer')}
          </button>
          {!mine && partner && (
            <p className="muted small">{theirs ? `🔒 ${t('{name} answered! Answer to see theirs 👀', { name: partner.displayName })}` : t('{name} hasn’t answered yet. Answers show once you both reply.', { name: partner.displayName })}</p>
          )}
        </form>
      ) : (
        <div className="question-answers">
          <FlipAnswer who={t('Me')} answer={mine} shown onEdit={() => { setText(mine?.data.text ?? ''); setEditing(true) }} />
          {partner && <FlipAnswer who={partner.displayName} answer={theirs} shown={both} />}
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  )
}

/** An answer card that flips over once both of us have answered. */
function FlipAnswer({ who, answer, shown, onEdit }: { who: string; answer: Item<AnswerData> | null; shown: boolean; onEdit?: () => void }) {
  return (
    <div className={shown ? 'flip-answer flipped' : 'flip-answer'}>
      <div className="flip-inner">
        <div className="flip-face flip-back" aria-hidden={shown}>
          <span aria-hidden>{answer ? '🔒' : '⏳'}</span>
          <span className="small">{answer ? t('Answered, hidden') : t('Waiting for {name}…', { name: who })}</span>
        </div>
        <div className="flip-face flip-front" aria-hidden={!shown}>
          <span className="flip-who">{who}</span>
          <p>{answer?.data.text}</p>
          {onEdit && (
            <button className="link-button" onClick={onEdit}>
              ✏️ {t('Edit')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** All our answers, day by day. */
export function QuestionsScreen({ space }: { space: Space }) {
  const answers = useItems<AnswerData>('answer')
  const days = answeredDays(answers.data ?? []).filter((d) => d !== todayISO())
  return (
    <div className="stack">
      <QuestionCard space={space} />
      {days.length > 0 && <h2 className="section-title">{t('Our answers')}</h2>}
      {days.map((d) => (
        <QuestionCard key={d} space={space} day={d} />
      ))}
    </div>
  )
}
