import { useRouter } from 'expo-router'
import { Share } from 'react-native'
import { useLanguage } from '../../i18n'
import { useAuth } from '../../features/auth/AuthProvider'
import { saveProfileFields } from '../../features/profile/useProfileSync'
import { usePreferences } from '../../features/settings/usePreferences'
import { SettingsScreen } from '../../screens'

export default function SettingsRoute() {
  const router = useRouter()
  const { language } = useLanguage()
  const { signOut } = useAuth()
  const { preferences, update, reset } = usePreferences()

  // TODO(F-05, W3): export and delete must call the real endpoints. Until then export shares local settings
  // and "delete" only clears the local settings and signs out. It does NOT delete the account.
  return (
    <SettingsScreen
      onOpenProfile={() => router.push('/profile')}
      preferences={preferences}
      onChange={(next) => {
        update(next)
        if (next.jewelryOpinion !== preferences.jewelryOpinion) saveProfileFields({ jewelryOpinion: next.jewelryOpinion }).catch(() => {})
      }}
      onExport={() => Share.share({ message: JSON.stringify({ language, preferences }, null, 2) }).then(() => undefined)}
      onDelete={() => {
        reset()
        signOut()
      }}
    />
  )
}
