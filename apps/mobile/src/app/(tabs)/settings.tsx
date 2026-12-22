import { useRouter } from 'expo-router'
import { Alert, Share } from 'react-native'
import { deleteMyAccount, exportMyData } from '../../api'
import { useLanguage } from '../../i18n'
import { useAuth } from '../../features/auth/AuthProvider'
import { useOnboarding } from '../../features/onboarding/OnboardingProvider'
import { usePreferences } from '../../features/settings/usePreferences'
import { SettingsScreen } from '../../screens'

export default function SettingsRoute() {
  const router = useRouter()
  const { t } = useLanguage()
  const { signOut, devMode, role } = useAuth()
  const { accountType: chosenType } = useOnboarding()
  const isShop = devMode ? chosenType === 'shop' : role === 'shop'
  const { preferences, update, reset } = usePreferences()

  // Jewelry opinion and the two alerts are saved to the profile by useProfileSync.
  // F-05: export and delete call the real endpoints (GET /me/export, DELETE /me). The screen asks for confirmation first.
  return (
    <SettingsScreen
      isShop={isShop}
      onSignOut={signOut}
      onOpenProfile={() => router.push('/profile')}
      preferences={preferences}
      onChange={update}
      onOpenConsents={() => router.push('/consents')}
      onExport={async () => {
        try {
          await Share.share({ message: await exportMyData() })
        } catch {
          Alert.alert(t('errorTitle'), t('errorBody'))
        }
      }}
      onDelete={async () => {
        try {
          await deleteMyAccount()
        } catch {
          // The server keeps the account when anything fails, so nothing is half-deleted: the user can try again.
          Alert.alert(t('errorTitle'), t('errorBody'))
          return
        }
        reset()
        await signOut()
      }}
    />
  )
}
