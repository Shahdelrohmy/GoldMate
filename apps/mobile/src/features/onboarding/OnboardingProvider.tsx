import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type AccountType = 'individual' | 'shop'
const KEY = '@goldmate_onboarding'

type OnboardingContextValue = {
  ready: boolean
  done: boolean
  accountType: AccountType
  /** Saved on the phone for now. It goes to the profile when the profile endpoint exists. */
  complete: (accountType: AccountType) => Promise<void>
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null)

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [done, setDone] = useState(false)
  const [accountType, setAccountType] = useState<AccountType>('individual')

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return
        const saved = JSON.parse(raw) as { done: boolean; accountType: AccountType }
        setDone(saved.done)
        setAccountType(saved.accountType)
      })
      .catch(() => {})
      .finally(() => setReady(true))
  }, [])

  const complete = useCallback(async (type: AccountType) => {
    setAccountType(type)
    setDone(true)
    await AsyncStorage.setItem(KEY, JSON.stringify({ done: true, accountType: type })).catch(() => {})
  }, [])

  const value = useMemo(() => ({ ready, done, accountType, complete }), [ready, done, accountType, complete])
  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>
}

export function useOnboarding(): OnboardingContextValue {
  const value = useContext(OnboardingContext)
  if (!value) throw new Error('useOnboarding must be used inside OnboardingProvider')
  return value
}
