import { useFocusEffect } from 'expo-router'
import { useCallback, useRef } from 'react'

/** Quietly reloads when the user comes back to the screen. The first focus is skipped: useAsyncData already loads on mount. */
export function useRefreshOnFocus(refresh: () => void) {
  const firstFocus = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false
        return
      }
      refresh()
    }, []), // eslint-disable-line react-hooks/exhaustive-deps
  )
}
