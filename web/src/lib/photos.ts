import { useEffect, useState } from 'react'
import { getToken } from './api'

/**
 * Photos need the sign-in token, which an <img src> cannot send, so they are fetched once and
 * shown from a local blob URL. Each photo is downloaded at most once per app session.
 */
const cache = new Map<string, Promise<string>>()

function load(id: string): Promise<string> {
  let url = cache.get(id)
  if (!url) {
    url = fetch(`/api/photos/${id}`, { headers: { Authorization: `Bearer ${getToken() ?? ''}` } }).then(async (res) => {
      if (!res.ok) throw new Error(`photo ${res.status}`)
      return URL.createObjectURL(await res.blob())
    })
    url.catch(() => cache.delete(id)) // let a later render try again
    cache.set(id, url)
  }
  return url
}

export function usePhotoUrl(id: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    setUrl(null)
    if (id) load(id).then((u) => !cancelled && setUrl(u), () => {})
    return () => {
      cancelled = true
    }
  }, [id])
  return url
}

/** Shrinks a photo from the phone to at most `max` pixels on its longest side, as JPEG. */
export async function shrinkImage(file: File, max = 1280, quality = 0.82): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not read that photo'))), 'image/jpeg', quality),
  )
}
