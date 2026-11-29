import { useRef, useState } from 'react'
import { t } from '../lib/i18n'
import { uploadPhotos } from '../lib/photos'

/**
 * Lets you pick one or many photos (camera or library), uploads them with progress, and hands
 * back their ids. Render `element` once, call `pick()` from any button, show `status`.
 */
export function usePhotoPicker(
  onUploaded: (photoIds: string[]) => void | Promise<void>,
  options: { multiple?: boolean; max?: number; type?: 'image/jpeg' | 'image/png'; limit?: number } = {},
) {
  const input = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const multiple = options.multiple ?? true

  async function handle(files: FileList) {
    setError(null)
    const chosen = [...files].slice(0, options.limit ?? 30)
    try {
      const { ids, failed } = await uploadPhotos(chosen, (done, total) => setProgress({ done, total }), options)
      if (ids.length) await onUploaded(ids)
      if (failed) setError(t("{n} photo(s) couldn't be uploaded. Try smaller ones.", { n: failed }))
    } catch {
      setError(t('Something went wrong. Please try again.'))
    } finally {
      setProgress(null)
    }
  }

  const element = (
    <input
      ref={input}
      type="file"
      accept="image/*"
      multiple={multiple}
      hidden
      onChange={(e) => {
        const files = e.target.files
        if (files?.length) handle(files)
        e.target.value = ''
      }}
    />
  )

  const status = progress
    ? progress.total > 1
      ? t('Uploading {done} of {total}…', { done: Math.min(progress.done + 1, progress.total), total: progress.total })
      : t('Uploading…')
    : null

  return { pick: () => input.current?.click(), busy: progress !== null, status, error, element }
}
