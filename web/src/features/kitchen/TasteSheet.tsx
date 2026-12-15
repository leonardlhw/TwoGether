import { useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { useSubmit } from '../../components/useSubmit'
import { api } from '../../lib/api'
import { getLang, t } from '../../lib/i18n'
import { ingName, matchIngredient } from './ingredients'
import { AVOID_COMMON, AVOID_GROUPS, type TasteData } from './kitchenLogic'
import { spiceText, type Kitchen } from './kitchenUi'

const SPICE_LABELS = ['Not spicy', 'A little', 'Spicy', 'Very spicy']

/**
 * What I won't eat and how spicy is OK; my partner's shows below. Ideas leave out anything either
 * of us won't eat, and stay at the spice the less brave of us likes.
 */
export function TasteSheet({ k, onClose }: { k: Kitchen; onClose: () => void }) {
  const mine = k.tastes.find((x) => x.owner === k.me)
  const theirs = k.partner ? k.tastes.find((x) => x.owner === k.partner!.id) : undefined
  const [avoid, setAvoid] = useState<string[]>(mine?.data.avoid ?? [])
  const [spice, setSpice] = useState<0 | 1 | 2 | 3>(mine?.data.spice ?? 3)
  const [other, setOther] = useState('')
  const { busy, error, run, setError } = useSubmit()
  const lang = getLang()
  const label = (id: string) => {
    const g = AVOID_GROUPS.find((x) => x.id === id)
    return g ? `${g.emoji} ${t(g.label)}` : ingName(id, lang)
  }
  const toggle = (id: string) => setAvoid((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]))
  const extra = avoid.filter((id) => !AVOID_GROUPS.some((g) => g.id === id) && !AVOID_COMMON.includes(id))

  function addOther() {
    const id = matchIngredient(other)
    if (!id) return setError(t('We don’t know “{name}” yet. Try another name.', { name: other }))
    setError(null)
    if (!avoid.includes(id)) setAvoid([...avoid, id])
    setOther('')
  }

  async function save() {
    const data: TasteData = { avoid, spice }
    if (await run(() => (mine ? api.updateItem<TasteData>(mine.id, data) : api.addItem<TasteData>('taste', data)))) {
      k.reload()
      onClose()
    }
  }

  return (
    <Sheet title={`⚙️ ${t('Our tastes')}`} onClose={onClose}>
      <div className="form">
        <p className="field-hint">{t('Ideas leave out what either of you won’t eat.')}</p>
        <div className="field">
          <span className="field-label">{t('How spicy can you go?')}</span>
          <div className="chips">
            {([0, 1, 2, 3] as const).map((n) => (
              <button key={n} type="button" className={spice === n ? 'chip selected' : 'chip'} onClick={() => setSpice(n)}>
                {n ? spiceText(n) : '🙂'} {t(SPICE_LABELS[n])}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="field-label">{t('I don’t eat')}</span>
          <div className="chips">
            {AVOID_GROUPS.map((g) => (
              <button key={g.id} type="button" className={avoid.includes(g.id) ? 'chip selected' : 'chip'} onClick={() => toggle(g.id)}>
                {g.emoji} {t(g.label)}
              </button>
            ))}
            {[...AVOID_COMMON, ...extra].map((id) => (
              <button key={id} type="button" className={avoid.includes(id) ? 'chip selected' : 'chip'} onClick={() => toggle(id)}>
                {ingName(id, lang)}
              </button>
            ))}
          </div>
          <div className="pantry-add-row">
            <input
              className="input"
              value={other}
              onChange={(e) => setOther(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addOther())}
              placeholder={t('Something else…')}
              aria-label={t('Something else I don’t eat')}
            />
            <button type="button" className="button" onClick={addOther} disabled={!other.trim()}>
              ＋
            </button>
          </div>
        </div>
        {k.partner && (
          <p className="muted small taste-partner">
            {k.partner.displayName}:{' '}
            {theirs
              ? [theirs.data.spice < 3 ? `${theirs.data.spice ? spiceText(theirs.data.spice) : '🙂'} ${t(SPICE_LABELS[theirs.data.spice])}` : '', ...(theirs.data.avoid ?? []).map(label)]
                  .filter(Boolean)
                  .join(' · ') || t('eats anything')
              : t('not set yet')}
          </p>
        )}
        {error && <p className="error">{error}</p>}
        <button type="button" className="button primary" onClick={() => void save()} disabled={busy}>
          {busy ? t('Saving…') : t('Save')}
        </button>
      </div>
    </Sheet>
  )
}
