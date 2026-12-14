import { Redirect } from 'expo-router'
import { useAuth } from '../features/auth/AuthProvider'
import { useShop } from '../features/shop/ShopProvider'
import { useOnboarding } from '../features/onboarding/OnboardingProvider'

export default function Index() {
  const { ready: authReady, signedIn } = useAuth()
  const { ready: onboardingReady, done } = useOnboarding()
  const { approved } = useShop()

  // Wait until saved states are loaded
  if (!authReady || !onboardingReady) {
    return null
  }

  // First launch: show onboarding
  if (!done) {
    return <Redirect href="/onboarding" />
  }

  // Onboarding completed, but user is not logged in
  if (!signedIn) {
    return <Redirect href="/auth" />
  }

  // User is logged in. An approved shop has its own tabs.
  if (approved) {
    return <Redirect href="/price-board" />
  }
  return <Redirect href="/(tabs)/prices" />
}