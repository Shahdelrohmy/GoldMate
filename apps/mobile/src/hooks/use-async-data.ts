import { useCallback, useEffect, useState } from 'react'
import type { ViewStatus } from '../types'

// Runs one async call and turns it into the 4 states the screens understand (ready / loading / error / empty).
export function useAsyncData<T>(load: () => Promise<T>, deps: unknown[], isEmpty?: (data: T) => boolean) {
  const [data, setData] = useState<T>()
  const [status, setStatus] = useState<ViewStatus>('loading')
  const [refreshing, setRefreshing] = useState(false)

  const run = useCallback(async (silent: boolean) => {
    if (silent) setRefreshing(true)
    else setStatus('loading')
    try {
      const result = await load()
      setData(result)
      setStatus(isEmpty?.(result) ? 'empty' : 'ready')
    } catch {
      setStatus('error')
    } finally {
      setRefreshing(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => {
    run(false)
  }, [run])

  return { data, status, refreshing, retry: () => run(false), refresh: () => run(true) }
}
