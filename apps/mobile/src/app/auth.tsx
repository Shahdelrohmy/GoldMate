import { useEffect } from 'react'
import { Alert } from 'react-native'
import { useAuth } from '../features/auth/AuthProvider'
import { useLanguage } from '../i18n'
import { AuthScreen, type AuthMode, type AuthValues } from '../screens'

export default function AuthRoute() {
  const { t } = useLanguage()
  const { signIn, signUp, resetPassword, adminBlocked, clearAdminBlocked } = useAuth()

  useEffect(() => {
    if (!adminBlocked) return
    Alert.alert(t('adminWebOnlyTitle'), t('adminWebOnlyBody'))
    clearAdminBlocked()
  }, [adminBlocked, clearAdminBlocked, t])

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

  async function onForgotPassword(email: string) {
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      Alert.alert(t('forgot'), t('forgotNeedEmail'))
      return
    }
    try {
      await resetPassword(email)
      // Same message whether or not the email has an account, so nobody can probe which emails exist.
      Alert.alert(t('forgotSentTitle'), t('forgotSentBody'))
    } catch (error) {
      Alert.alert(t('errorTitle'), error instanceof Error ? error.message : t('errorBody'))
    }
  }

  return <AuthScreen onSubmit={onSubmit} onForgotPassword={onForgotPassword} />
}
