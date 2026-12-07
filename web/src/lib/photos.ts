import { useEffect, useState } from 'react'
import { ApiError, api, getToken } from './api'
import { reportPhotoTime, setUploadProgress } from './netStatus'
import { PHOTO_CACHE } from './cache'

/**
 * Photos need the sign-in token, which an <img src> cannot send, so they are fetched once and
 * shown from a local blob URL. Each photo is downloaded at most once per app session.
 */
const cache = new Map<string, Promise<string>>()

/** From the phone's photo store if we have it; otherwise download it once and keep it there. */
async function loadBlob(id: string): Promise<Blob> {
  const path = `/api/photos/${id}`
  const store = 'caches' in window ? await caches.open(PHOTO_CACHE).catch(() => null) : null
  const saved = await store?.match(path).catch(() => undefined)
  if (saved) return saved.blob()
  const res = await fetch(path, { headers: { Authorization: `Bearer ${getToken() ?? ''}` } })
  if (!res.ok) throw new Error(`photo ${res.status}`)
  if (store) await store.put(path, res.clone()).catch(() => {})
  return res.blob()
}

function load(id: string): Promise<string> {
  let url = cache.get(id)
  if (!url) {
    url = loadBlob(id).then((blob) => URL.createObjectURL(blob))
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

/**
 * Shrinks a photo from the phone to at most `max` pixels on its longest side, as JPEG
 * (or PNG, which keeps transparency, for stickers).
 */
export async function shrinkImage(file: File, max = 1280, quality = 0.82, type: 'image/jpeg' | 'image/png' = 'image/jpeg'): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not read that photo'))), type, quality),
  )
}

/** Loads a photo as a Blob (for saving or sharing). */
export async function photoBlob(id: string): Promise<Blob> {
  const url = await load(id)
  return (await fetch(url)).blob()
}

/**
 * Shrinks and uploads several photos one after another, reporting progress (done, total).
 * Returns the ids of the photos that uploaded; any that failed are skipped.
 */
/** Photos sent at the same time. Each waits mostly on the network, so a few at once finish much sooner. */
export const UPLOADS_AT_ONCE = 3

/**
 * Shrinks and sends each file, keeping the ids in the order the photos were picked. Shrinking runs
 * one at a time (a full-size iPhone photo takes ~48 MB while it's read), sending up to `atOnce`.
 */
export async function uploadAll(
  files: File[],
  shrink: (file: File) => Promise<Blob>,
  send: (blob: Blob) => Promise<string>,
  onDone: (done: number, ms: number) => void,
  atOnce = UPLOADS_AT_ONCE,
): Promise<{ ids: string[]; failed: number; offline: number }> {
  const results: (string | null)[] = new Array(files.length).fill(null)
  let failed = 0
  let offline = 0
  let done = 0
  let next = 0
  let shrinking: Promise<unknown> = Promise.resolve()

  async function worker() {
    while (next < files.length) {
      const i = next++
      const started = Date.now()
      try {
        // Wait for the photo before to finish shrinking, then shrink this one.
        const blob = (shrinking = shrinking.then(
          () => shrink(files[i]),
          () => shrink(files[i]),
        )) as Promise<Blob>
        results[i] = await send(await blob)
      } catch (e) {
        failed++
        if (e instanceof ApiError && e.status === 0) offline++
      }
      onDone(++done, Date.now() - started)
    }
  }

  await Promise.all(Array.from({ length: Math.min(atOnce, files.length) }, worker))
  return { ids: results.filter((id): id is string => id !== null), failed, offline }
}

export async function uploadPhotos(
  files: FileList | File[],
  onProgress?: (done: number, total: number) => void,
  options: { max?: number; type?: 'image/jpeg' | 'image/png' } = {},
): Promise<{ ids: string[]; failed: number; offline: number }> {
  const list = [...files]
  const progress = (done: number) => {
    onProgress?.(done, list.length)
    setUploadProgress({ done, total: list.length })
  }
  progress(0)
  try {
    return await uploadAll(
      list,
      (file) => shrinkImage(file, options.max ?? 1280, 0.82, options.type ?? 'image/jpeg'),
      (blob) => api.uploadPhoto(blob),
      (done, ms) => {
        reportPhotoTime(ms)
        progress(done)
      },
    )
  } finally {
    setUploadProgress(null)
  }
}
