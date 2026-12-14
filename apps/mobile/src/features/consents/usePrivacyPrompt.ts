import { useRouter } from 'expo-router'
import { useEffect } from 'react'
import { getConsents } from '../../api'
import { useAuth } from '../auth/AuthProvider'

/**
 * First sign-in: when the privacy consent was never answered, open the privacy screen.
 * If the server cannot be reached nothing happens and it is asked again next time.
 */
export function usePrivacyPrompt() {
  const router = useRouter()
  const { signedIn, ownerKey } = useAuth()

  useEffect(() => {
    if (!signedIn) return
    let cancelled = false
    getConsents(ownerKey)
      .then((consents) => {
        const privacy = consents.find((c) => c.consent_type === 'privacy')
        if (!cancelled && privacy && privacy.created_at === null) router.push('/privacy')
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [signedIn, ownerKey, router])
}
