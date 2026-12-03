import { Stack } from 'expo-router'
import { useEffect, useState } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AuthProvider, useAuth } from '../features/auth/AuthProvider'
import { OnboardingProvider, useOnboarding } from '../features/onboarding/OnboardingProvider'
import { i18nReady } from '../i18n'
import { ThemeProvider, useTheme } from '../theme'

// Order of screens: onboarding (first launch only) -> auth -> tabs. Expo Router hides the screens the user may not open yet.
function Routes() {
  const { ready: authReady, signedIn } = useAuth()
  const { ready: onboardingReady, done } = useOnboarding()
  const [i18nLoaded, setI18nLoaded] = useState(false)
  const { colors } = useTheme()

  useEffect(() => {
    i18nReady.then(() => setI18nLoaded(true))
  }, [])

  if (!authReady || !onboardingReady || !i18nLoaded) return null

  // contentStyle: without our own background the stack shows a light default for a moment while moving between screens.
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!done}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={done && !signedIn}>
        <Stack.Screen name="auth" />
      </Stack.Protected>
      <Stack.Protected guard={done && signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add-piece" />
        <Stack.Screen name="piece/[id]" />
        <Stack.Screen name="making-charges" />
        <Stack.Screen name="price-check" />
      </Stack.Protected>
    </Stack>
  )
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <OnboardingProvider>
          <AuthProvider>
            <Routes />
          </AuthProvider>
        </OnboardingProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  )
}
