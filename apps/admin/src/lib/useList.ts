import { useCallback, useEffect, useState } from 'react'
import { errorText } from '../components/feedbackContext'

/** Loads a list once, and again on `reload`. `failed` is a readable message, never a raw error. */
export function useList<T>(load: () => Promise<T[]>) {
  const [rows, setRows] = useState<T[]>()
  const [failed, setFailed] = useState<string>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    load()
      .then((data) => {
        if (cancelled) return
        setRows(data)
        setFailed(undefined)
      })
      .catch((e) => !cancelled && setFailed(errorText(e)))
    return () => {
      cancelled = true
    }
    // `load` is a stable module function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  return { rows, failed, reload }
}
