import { useRouter } from 'expo-router'
import { Alert, Share } from 'react-native'
import { deleteMyAccount, exportMyData, setActivityConsent } from '../../api'
import { useLanguage } from '../../i18n'
import { useAuth } from '../../features/auth/AuthProvider'
import { usePreferences } from '../../features/settings/usePreferences'
import { SettingsScreen } from '../../screens'

export default function SettingsRoute() {
  const router = useRouter()
  const { t } = useLanguage()
  const { signOut } = useAuth()
  const { preferences, update, reset } = usePreferences()

  // F-05: export and delete call the real endpoints (GET /me/export, DELETE /me). The screen asks for confirmation first.
  return (
    <SettingsScreen
      onOpenProfile={() => router.push('/profile')}
      preferences={preferences}
      onChange={(next) => {
        update(next)
        // Jewelry opinion and the two alerts are saved to the profile by useProfileSync. The analytics toggle is a consent:
        // each change is appended to the consents log, and if that fails the toggle goes back so the screen never lies.
        if (next.analyticsConsent !== preferences.analyticsConsent) {
          setActivityConsent(next.analyticsConsent).catch(() => {
            update({ ...next, analyticsConsent: preferences.analyticsConsent })
            Alert.alert(t('errorTitle'), t('errorBody'))
          })
        }
      }}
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
