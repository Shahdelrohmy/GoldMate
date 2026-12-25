import { useRouter } from 'expo-router'
import { useAuth } from '../features/auth/AuthProvider'
import { useShop } from '../features/shop/ShopProvider'
import { useOnboarding } from '../features/onboarding/OnboardingProvider'
import { ProfileScreen } from '../screens'
import { goBack } from '../utils/navigation'

export default function ProfileRoute() {
  const router = useRouter()
  const { user, devMode, role, signOut } = useAuth()
  const { accountType: chosenType } = useOnboarding()
  const { shop } = useShop()
  // Real role from the server. The onboarding choice is only used in dev mode (no Supabase).
  const accountType = devMode ? chosenType : role === 'shop' ? 'shop' : 'individual'
  return (
    <ProfileScreen
      onBack={() => goBack(router)}
      name={user?.name ?? null}
      email={user?.email ?? null}
      accountType={accountType}
      devMode={devMode}
      onSignOut={signOut}
      shop={shop}
      onOpenShop={() => router.push('/shop')}
      onOpenOrders={() => router.push('/my-orders')}
      onOpenNotifications={() => router.push('/notifications')}
    />
  )
}
