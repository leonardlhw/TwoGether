import { lazy, Suspense, useMemo, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { timeAgo } from '../../lib/dates'
import { usePresence, useItems } from '../../lib/hooks'
import { t } from '../../lib/i18n'
import { distanceLabel, kmBetween, mapLink, nearness, setLocationSharing, type LocationData } from '../../lib/location'
import type { MapPoint } from './MapView'

const MapView = lazy(() => import('./MapView'))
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
    <Sheet title={`📍 ${mine ? t('My location') : props.member.displayName}`} onClose={props.onClose} dirty={false}>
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

const initial = (name: string) => [...name.trim()][0]?.toUpperCase() ?? '?'

/**
 * Under the notes: both of us on a little map, and how far apart we are. Shown once either of us
 * shares; tap for a bigger map you can move and zoom.
 */
export function DistanceCard({ space }: { space: Space }) {
  const locations = useItems<LocationData>('location')
  const [big, setBig] = useState(false)
  const list = locations.data ?? []
  const partner = space.members.find((m) => m.id !== space.me) ?? null
  const mine = list.find((l) => l.owner === space.me) ?? null
  const theirs = partner ? (list.find((l) => l.owner === partner.id) ?? null) : null
  const me = space.members.find((m) => m.id === space.me)
  const points = useMemo<MapPoint[]>(
    () =>
      [
        mine && { lat: mine.data.lat, lng: mine.data.lng, label: initial(me?.displayName ?? t('Me')), mine: true },
        theirs && partner && { lat: theirs.data.lat, lng: theirs.data.lng, label: initial(partner.displayName), mine: false },
      ].filter(Boolean) as MapPoint[],
    // Only move the map when a spot really changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mine?.data.lat, mine?.data.lng, theirs?.data.lat, theirs?.data.lng],
  )
  if (!partner || !theirs) return null
  const km = mine ? kmBetween(mine.data, theirs.data) : null
  const stale = Date.now() - new Date(theirs.data.at).getTime() > STALE_MS
  const head =
    km !== null ? (
      <>
        <strong>{t('{d} apart', { d: distanceLabel(km) })}</strong>
        <span className="near-tag">{t(nearness(km))}</span>
      </>
    ) : (
      <strong>📍 {theirs.data.place.split(/[,，]/)[0] || partner.displayName}</strong>
    )
  const foot = (
    <span className={stale ? 'muted small stale' : 'muted small'}>
      {partner.displayName}: {theirs.data.place || t('Somewhere without a name')} · {t('Updated {when}', { when: timeAgo(theirs.data.at) })}
      {!mine && ` · ${t('Share yours to see how far apart you are')}`}
    </span>
  )
  return (
    <>
      <button className="card distance-card" onClick={() => setBig(true)}>
        <div className="distance-head">{head}</div>
        <Suspense fallback={<div className="map-view" />}>
          <MapView points={points} interactive={false} />
        </Suspense>
        {foot}
      </button>
      {big && (
        <Sheet title={km !== null ? `📍 ${t('{d} apart', { d: distanceLabel(km) })}` : `📍 ${partner.displayName}`} onClose={() => setBig(false)}>
          <div className="form">
            <Suspense fallback={<div className="map-view big" />}>
              <MapView points={points} interactive />
            </Suspense>
            {km !== null && <p className="near-line"><span className="near-tag">{t(nearness(km))}</span> {t('in a straight line')}</p>}
            {[mine && { who: t('Me'), l: mine }, { who: partner.displayName, l: theirs }].filter(Boolean).map((x) => {
              const { who, l } = x as { who: string; l: Item<LocationData> }
              return (
                <div className="location-card" key={l.id}>
                  <strong>{who}: {l.data.place || t('Somewhere without a name')}</strong>
                  <span className="muted small">{t('Updated {when}', { when: timeAgo(l.data.at) })}</span>
                  <a className="button small" href={mapLink({ ...l.data })} target="_blank" rel="noreferrer">
                    🗺️ {t('Open in Maps')}
                  </a>
                </div>
              )
            })}
          </div>
        </Sheet>
      )}
    </>
  )
}
