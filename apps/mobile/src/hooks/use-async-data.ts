import { useCallback, useEffect, useRef, useState } from 'react'
import type { ViewStatus } from '../types'

// Runs one async call and turns it into the 4 states the screens understand (ready / loading / error / empty).
// The loading skeleton is shown only while there is NOTHING to show yet. Later reloads (coming back to the screen,
// changing the chart range, pull to refresh) keep the old data on screen and update it quietly: no flicker.
export function useAsyncData<T>(load: () => Promise<T>, deps: unknown[], isEmpty?: (data: T) => boolean) {
  const [data, setData] = useState<T>()
  const [status, setStatus] = useState<ViewStatus>('loading')
  // The last error, so a screen can tell the user WHY loading failed (see api/error-reason.ts).
  const [error, setError] = useState<unknown>()
  const [refreshing, setRefreshing] = useState(false)
  const hasData = useRef(false)

  const run = useCallback(async (silent: boolean) => {
    if (silent || hasData.current) setRefreshing(true)
    else setStatus('loading')
    try {
      const result = await load()
      hasData.current = true
      setData(result)
      setError(undefined)
      setStatus(isEmpty?.(result) ? 'empty' : 'ready')
    } catch (caught) {
      hasData.current = false
      setError(caught)
      setStatus('error')
    } finally {
      setRefreshing(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => {
    run(false)
  }, [run])

  return { data, status, error, refreshing, retry: () => run(false), refresh: () => run(true) }
}
