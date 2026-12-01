import { formatLongDate, todayISO } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { usePhotoUrl } from '../../lib/photos'
import type { Item, Space } from '../../lib/types'
import { petAge, speciesEmoji, type PetData } from './pets'

/** A short, stable ID number made from the pet's record id, like "TG-3F2A-91C0". */
export function petIdNumber(id: string): string {
  const hex = id.replace(/-/g, '').toUpperCase()
  return `TG-${hex.slice(0, 4)}-${hex.slice(4, 8)}`
}

function ageText(birthday: string) {
  const { years, months } = petAge(birthday, todayISO())
  if (years === 0) return months === 1 ? t('1 month old') : t('{n} months old', { n: months })
  return months ? t('{y} y {m} m old', { y: years, m: months }) : years === 1 ? t('1 year old') : t('{y} years old', { y: years })
}

/** A cute pet identity card: photo, name, type, birthday, age, and who loves it. */
export function PetIdCard({ pet, space, compact }: { pet: Item<PetData>; space: Space; compact?: boolean }) {
  const photo = usePhotoUrl(pet.data.photoId)
  const owners = space.members.map((m) => m.displayName).join(' & ')
  return (
    <div className={compact ? 'pet-id compact' : 'pet-id'}>
      <div className="pet-id-head">
        <span>🐾 {t('TwoGether Pet ID')}</span>
        <span className="pet-id-no">{petIdNumber(pet.id)}</span>
      </div>
      <div className="pet-id-body">
        <div className="pet-id-photo">
          {photo ? <img src={photo} alt={pet.data.name} /> : <span aria-hidden>{speciesEmoji(pet.data.species)}</span>}
        </div>
        <dl className="pet-id-fields">
          <div>
            <dt>{t('Name')}</dt>
            <dd className="pet-id-name">{pet.data.name}</dd>
          </div>
          <div>
            <dt>{t('Type')}</dt>
            <dd>
              {speciesEmoji(pet.data.species)} {t(pet.data.species)}
            </dd>
          </div>
          {pet.data.birthday && (
            <>
              <div>
                <dt>{t('Birthday')}</dt>
                <dd>{formatLongDate(pet.data.birthday)}</dd>
              </div>
              <div>
                <dt>{t('Age')}</dt>
                <dd>{ageText(pet.data.birthday)}</dd>
              </div>
            </>
          )}
        </dl>
      </div>
      <div className="pet-id-foot">
        <span>
          {t('Loved by')} <strong>{owners}</strong>
        </span>
        <span className="pet-id-stamp" aria-hidden>
          ♥
        </span>
      </div>
    </div>
  )
}
