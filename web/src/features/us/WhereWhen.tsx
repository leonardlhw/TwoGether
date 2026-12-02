import { useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { timeAgo } from '../../lib/dates'
import { usePresence, useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { distanceLabel, kmBetween, mapLink, setLocationSharing, type LocationData } from '../../lib/location'
import { myPrefs, type PrefsData } from '../../lib/prefs'
import type { Item, Member, Space } from '../../lib/types'

/** Older than this, the spot is shown as "last seen …" so nobody takes it for right now. */
const STALE_MS = 3 * 3_600_000

/**
 * Under each of us in the notes: where we are (if shared) and, for my partner, whether they're
 * online or when they were last active (like in chat). Tap for the details, or to share mine.
 */
export function WhereWhen({ space, member }: { space: Space; member: Member }) {
  const mine = member.id === space.me
  const locations = useItems<LocationData>('location')
  const prefs = useItems<PrefsData>('prefs')
  const { online, lastActive } = usePresence(mine ? undefined : member.id)
  const [open, setOpen] = useState(false)
  const list = locations.data ?? []
  const spot = list.find((l) => l.owner === member.id) ?? null
  const myspot = list.find((l) => l.owner === space.me) ?? null
  const sharing = !!myPrefs(prefs.data, space.me)?.data.shareLocation
  const km = spot && myspot && !mine ? kmBetween(spot.data, myspot.data) : null
  const stale = spot ? Date.now() - new Date(spot.data.at).getTime() > STALE_MS : false

  const where = spot ? `📍 ${spot.data.place.split(/[,，]/)[0] || (km !== null ? distanceLabel(km) : t('Location'))}` : mine ? `📍 ${t('Share location')}` : ''
  const when = mine ? '' : online ? `🟢 ${t('online')}` : lastActive ? t('active {when}', { when: timeAgo(lastActive) }) : ''
  if (!where && !when) return null

  return (
    <>
      <button className={['where-when', mine && !spot ? 'off' : '', stale ? 'stale' : ''].filter(Boolean).join(' ')} onClick={() => setOpen(true)}>
        {where && <span>{where}</span>}
        {when && <span className={online ? 'on' : undefined}>{when}</span>}
      </button>
      {open && (
        <LocationSheet
          member={member}
          mine={mine}
          spot={spot}
          km={km}
          online={online}
          lastActive={lastActive}
          sharing={sharing}
          prefsItem={myPrefs(prefs.data, space.me)}
          partnerName={space.members.find((m) => m.id !== space.me)?.displayName ?? ''}
          onClose={() => setOpen(false)}
          onChanged={() => {
            prefs.reload()
            locations.reload()
          }}
        />
      )}
    </>
  )
}

function LocationSheet(props: {
  member: Member
  mine: boolean
  spot: Item<LocationData> | null
  km: number | null
  online: boolean
  lastActive?: string
  sharing: boolean
  prefsItem: Item<PrefsData> | null
  partnerName: string
  onClose: () => void
  onChanged: () => void
}) {
  const { spot, mine } = props
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function toggle(on: boolean) {
    setBusy(true)
    setError(null)
    try {
      await setLocationSharing(props.prefsItem, on)
      props.onChanged()
    } catch (e) {
      // Refused (or the phone has location off for the app).
      setError(e instanceof GeolocationPositionError || (e instanceof Error && e.message === 'location')
        ? t('TwoGether can’t get your location. Allow location for it in your phone’s settings, then try again.')
        : t('Something went wrong. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title={`📍 ${mine ? t('My location') : props.member.displayName}`} onClose={props.onClose}>
      <div className="form location-sheet">
        {spot ? (
          <div className="location-card">
            <strong>{spot.data.place || t('Somewhere without a name')}</strong>
            <span className="muted small">
              {t('Updated {when}', { when: timeAgo(spot.data.at) })}
              {props.km !== null && ` · ${t('{d} from you', { d: distanceLabel(props.km) })}`}
            </span>
            <a className="button" href={mapLink({ ...spot.data })} target="_blank" rel="noreferrer">
              🗺️ {t('Open in Maps')}
            </a>
          </div>
        ) : (
          <p className="muted">{mine ? t('You’re not sharing your location.') : t('{name} isn’t sharing their location.', { name: props.member.displayName })}</p>
        )}
        {!mine && (
          <p className="small">
            {props.online ? `🟢 ${t('Using TwoGether right now')}` : props.lastActive ? `🕒 ${t('active {when}', { when: timeAgo(props.lastActive) })}` : ''}
          </p>
        )}
        {mine && (
          <>
            <label className="check">
              <input type="checkbox" checked={props.sharing} disabled={busy} onChange={(e) => void toggle(e.target.checked)} />
              {t('Share my location with {name}', { name: props.partnerName })}
            </label>
            <p className="field-hint">
              {t('It updates while TwoGether is open on your phone (not in the background). Turning it off deletes it. Only a rough position is sent to OpenStreetMap to find the place name.')}
            </p>
          </>
        )}
        {error && <p className="error">{error}</p>}
      </div>
    </Sheet>
  )
}
