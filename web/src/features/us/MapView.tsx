import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'

export interface MapPoint {
  lat: number
  lng: number
  /** Shown in the pin: an initial or emoji. */
  label: string
  mine: boolean
}

/** A small OpenStreetMap map with a pin for each of us and a dashed line between. Loaded only when shown. */
export default function MapView({ points, interactive }: { points: MapPoint[]; interactive: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!box.current || points.length === 0) return
    const map = L.map(box.current, {
      zoomControl: interactive,
      dragging: interactive,
      touchZoom: interactive,
      scrollWheelZoom: interactive,
      doubleClickZoom: interactive,
      boxZoom: false,
      keyboard: interactive,
      attributionControl: true,
    })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap',
    }).addTo(map)
    map.attributionControl.setPrefix(false)
    const latlngs = points.map((p) => L.latLng(p.lat, p.lng))
    for (const p of points) {
      L.marker([p.lat, p.lng], {
        icon: L.divIcon({ className: `map-pin ${p.mine ? 'mine' : 'theirs'}`, html: `<span><b>${escape(p.label)}</b></span>`, iconSize: [34, 34], iconAnchor: [17, 34] }),
        keyboard: false,
        interactive: false,
      }).addTo(map)
    }
    if (latlngs.length > 1) {
      L.polyline(latlngs, { className: 'map-line', weight: 4, dashArray: '8 8', opacity: 1, lineCap: 'round' }).addTo(map)
      map.fitBounds(L.latLngBounds(latlngs), { padding: [40, 40], maxZoom: 15 })
    } else {
      map.setView(latlngs[0], 14)
    }
    return () => {
      map.remove()
    }
  }, [points, interactive])
  return <div ref={box} className={interactive ? 'map-view big' : 'map-view'} />
}

function escape(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}
