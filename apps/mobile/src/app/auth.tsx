import { Alert } from 'react-native'
import { useAuth } from '../features/auth/AuthProvider'
import { useLanguage } from '../i18n'
import { AuthScreen, type AuthMode, type AuthValues } from '../screens'

export default function AuthRoute() {
  const { t } = useLanguage()
  const { signIn, signUp, resetPassword } = useAuth()

  async function onSubmit(mode: AuthMode, values: AuthValues) {
    try {
      if (mode === 'login') {
        await signIn(values)
      } else {
        const { needsEmailConfirmation } = await signUp(values)
        if (needsEmailConfirmation) Alert.alert(t('checkEmailTitle'), t('checkEmailBody'))
      }
    } catch (error) {
      Alert.alert(t('errorTitle'), error instanceof Error ? error.message : t('errorBody'))
    }
  }

  // Needs the email typed in the form; the screen has no email callback yet, so this asks for it in a prompt-free way.
  // TODO: ask A to pass the typed email to onForgotPassword(email).
  return <AuthScreen onSubmit={onSubmit} onForgotPassword={() => Alert.alert(t('forgot'), t('forgotSoon'))} />
}
