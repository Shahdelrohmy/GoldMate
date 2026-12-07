import { useRouter } from 'expo-router'
import { useAuth } from '../features/auth/AuthProvider'
import { useOnboarding } from '../features/onboarding/OnboardingProvider'
import { ProfileScreen } from '../screens'

export default function ProfileRoute() {
  const router = useRouter()
  const { user, devMode, role, signOut } = useAuth()
  const { accountType: chosenType } = useOnboarding()
  // Real role from the server. The onboarding choice is only used in dev mode (no Supabase).
  const accountType = devMode ? chosenType : role === 'shop' ? 'shop' : 'individual'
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
