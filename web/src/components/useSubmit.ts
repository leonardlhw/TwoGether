import { useState } from 'react'
import { t } from '../lib/i18n'

/** Runs an async action for a form: tracks "busy" and keeps the error message to show. */
export function useSubmit() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true)
    setError(null)
    try {
      await action()
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Something went wrong. Please try again.'))
      return false
    } finally {
      setBusy(false)
    }
  }

  return { busy, error, run, setError }
}
