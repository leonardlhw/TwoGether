import { useState } from 'react'
import { t } from '../../lib/i18n'
import { SETTLE_UP } from '../../lib/money'

/** Categories: the usual ones, plus any custom ones we've used before, plus "Custom…". */
export function CategoryPicker(props: { value: string; options: readonly string[]; used: string[]; onChange: (c: string) => void; label?: string; placeholder?: string }) {
  const known = [...props.options, ...props.used.filter((u) => !props.options.includes(u) && u !== SETTLE_UP)]
  const [custom, setCustom] = useState(!known.includes(props.value) && props.value !== SETTLE_UP ? props.value : '')
  const [typing, setTyping] = useState(!!custom)
  return (
    <div className="field">
      <span className="field-label">{props.label ?? t('Category')}</span>
      <div className="chips">
        {known.map((c) => (
          <button type="button" key={c} className={c === props.value ? 'chip selected' : 'chip'} onClick={() => { setTyping(false); props.onChange(c) }}>
            {t(c)}
          </button>
        ))}
        <button type="button" className={typing ? 'chip selected' : 'chip'} onClick={() => setTyping(true)}>
          ✏️ {t('Custom…')}
        </button>
      </div>
      {typing && (
        <input
          className="custom-category"
          value={custom}
          autoFocus
          maxLength={24}
          placeholder={props.placeholder ?? t('e.g. Pets, Gym, Travel')}
          aria-label={t('Custom category')}
          onChange={(e) => {
            setCustom(e.target.value)
            props.onChange(e.target.value.trim() || 'Other')
          }}
        />
      )}
    </div>
  )
}

