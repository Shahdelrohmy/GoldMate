import AsyncStorage from '@react-native-async-storage/async-storage'
import { useCallback, useEffect, useState } from 'react'
import type { Preferences } from '../../types'

const KEY = '@goldmate_preferences'
export const defaultPreferences: Preferences = { jewelryOpinion: 'include', priceAlerts: true, zakatReminders: true, analyticsConsent: false }

// Local only for now (F-03). Saving to the server comes with the consent endpoints (F-05, W3).
export function usePreferences() {
  const [preferences, setPreferences] = useState<Preferences>(defaultPreferences)

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setPreferences({ ...defaultPreferences, ...JSON.parse(raw) }))
      .catch(() => {})
  }, [])

  const update = useCallback((next: Preferences) => {
    setPreferences(next)
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {})
  }, [])

  const reset = useCallback(() => {
    setPreferences(defaultPreferences)
    AsyncStorage.removeItem(KEY).catch(() => {})
  }, [])

  return { preferences, update, reset }
}
