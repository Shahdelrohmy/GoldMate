import { useRouter } from 'expo-router'
import { useAuth } from '../features/auth/AuthProvider'
import { useShop } from '../features/shop/ShopProvider'
import { useOnboarding } from '../features/onboarding/OnboardingProvider'
import { ProfileScreen } from '../screens'

export default function ProfileRoute() {
  const router = useRouter()
  const { user, devMode, signOut } = useAuth()
  const { accountType } = useOnboarding()
  const { shop } = useShop()
  return (
    <ProfileScreen
      onBack={() => router.back()}
      name={user?.name ?? null}
      email={user?.email ?? null}
      accountType={accountType}
      devMode={devMode}
      onSignOut={signOut}
      shopRegistered={shop !== null}
      onOpenShop={() => router.push('/shop')}
    />
  )
}
