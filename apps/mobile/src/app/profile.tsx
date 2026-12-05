import { useRouter } from 'expo-router'
import { useAuth } from '../features/auth/AuthProvider'
import { useOnboarding } from '../features/onboarding/OnboardingProvider'
import { ProfileScreen } from '../screens'

export default function ProfileRoute() {
  const router = useRouter()
  const { user, devMode, signOut } = useAuth()
  const { accountType } = useOnboarding()
  return (
    <ProfileScreen
      onBack={() => router.back()}
      name={user?.name ?? null}
      email={user?.email ?? null}
      accountType={accountType}
      devMode={devMode}
      onSignOut={signOut}
    />
  )
}
