import { Segmented } from '../../components/Segmented'
import { useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { myPrefs, savePrefs, type PrefsData } from '../../lib/prefs'
import { showToast } from '../../lib/toast'

/** Do meals and moments I add also show up in our chat? (On unless I turn them off.) */
export function ShareToChatCard({ me }: { me: string }) {
  const prefs = useItems<PrefsData>('prefs')
  const item = myPrefs(prefs.data, me)
  const set = (patch: Partial<PrefsData>) =>
    // Not loaded yet: wait, so a tap can't replace my saved settings with a fresh copy.
    prefs.data &&
    savePrefs(item, { tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...item?.data, ...patch })
      .then(prefs.reload)
      .catch(() => showToast(t('Couldn’t save. Please try again.')))
  const rows: { key: 'shareMeals' | 'shareMoments'; label: string; hint: string }[] = [
    { key: 'shareMeals', label: `🍽️ ${t('Meals I log in Food')}`, hint: t('A little card with what you ate, where and how it was.') },
    { key: 'shareMoments', label: `📸 ${t('Moments I post')}`, hint: t('A card your partner can tap to watch it.') },
  ]
  return (
    <section className="card form">
      <h2>💬 {t('Share to chat')}</h2>
      <p className="muted small">{t('When you add these, they also show up in your chat. You can still untick it for one.')}</p>
      {rows.map((r) => (
        <div className="field" key={r.key}>
          <span className="field-label">{r.label}</span>
          <Segmented
            label={r.label}
            value={item?.data[r.key] === false ? 'off' : 'on'}
            options={[
              { value: 'on', label: t('On') },
              { value: 'off', label: t('Off') },
            ]}
            onChange={(v) => set({ [r.key]: v === 'on' })}
          />
          <span className="field-hint">{r.hint}</span>
        </div>
      ))}
    </section>
  )
}

/** My default for sharing this kind to chat. */
export function useShareDefault(me: string, key: 'shareMeals' | 'shareMoments'): boolean {
  const prefs = useItems<PrefsData>('prefs')
  return myPrefs(prefs.data, me)?.data[key] !== false
}
