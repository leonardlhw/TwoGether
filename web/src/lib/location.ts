import { useEffect } from 'react'
import { api } from './api'
import { useItems } from './hooks'
import { getLang } from './i18n'
import { myPrefs, savePrefs, type PrefsData } from './prefs'
import type { Item } from './types'

/** Where someone was last, shared with their partner (one record each, kept up to date). */
export interface LocationData {
  lat: number
  lng: number
  accuracy?: number
  /** When it was taken (ISO). */
  at: string
  /** "Mid Valley, Kuala Lumpur", or '' if the name couldn't be found. */
  place: string
}

/** Every 3 minutes while the app is open (and each time it comes back), not more than every 2. */
const EVERY_MS = 3 * 60_000
const AT_MOST_MS = 2 * 60_000

function here(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, maximumAge: AT_MOST_MS, timeout: 20_000 }),
  )
}

async function send(): Promise<void> {
  const p = await here()
  await api.putLocation({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, lang: getLang() })
}

/** While I share my location: send it when the app opens, comes back to the screen, and every few minutes. */
export function useShareLocation(me: string) {
  const prefs = useItems<PrefsData>('prefs')
  const on = !!myPrefs(prefs.data, me)?.data.shareLocation
  useEffect(() => {
    if (!on || typeof navigator === 'undefined' || !('geolocation' in navigator)) return
    let last = 0
    const tick = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < AT_MOST_MS) return
      last = Date.now()
      send().catch(() => {})
    }
    tick()
    const id = setInterval(tick, EVERY_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [on])
}

/** Turn sharing on (asks the phone for permission first) or off (my location is deleted). */
export async function setLocationSharing(prefsItem: Item<PrefsData> | null, on: boolean): Promise<void> {
  if (on) {
    if (!('geolocation' in navigator)) throw new Error('location')
    await send() // the permission question shows here; refused → nothing is turned on
    await savePrefs(prefsItem, { ...prefsItem?.data, tz: prefsItem?.data.tz ?? '', shareLocation: true })
  } else {
    await savePrefs(prefsItem, { ...prefsItem?.data, tz: prefsItem?.data.tz ?? '', shareLocation: false })
    await api.stopLocation()
  }
}

/** Distance in km between two spots. */
export function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(s))
}

/** "350 m", "3.2 km", "48 km". */
export function distanceLabel(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`
}

/** A link that opens the spot in Apple Maps on iPhone/iPad, Google Maps elsewhere. */
export function mapLink(l: { lat: number; lng: number; place?: string }): string {
  const apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent)
  const label = encodeURIComponent(l.place || '')
  return apple ? `https://maps.apple.com/?ll=${l.lat},${l.lng}&q=${label || `${l.lat},${l.lng}`}` : `https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}`
}

/** How near we are, in words. */
export function nearness(km: number): string {
  if (km < 0.2) return 'Together 💞'
  if (km < 2) return 'Very close'
  if (km < 15) return 'Nearby'
  if (km < 100) return 'A bit far'
  return 'Far apart'
}
