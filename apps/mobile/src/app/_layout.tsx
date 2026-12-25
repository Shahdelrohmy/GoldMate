import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router'
import * as SystemUI from 'expo-system-ui'
import { useEffect, useMemo, useState } from 'react'
import { Platform } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AuthProvider, useAuth } from '../features/auth/AuthProvider'
import { OnboardingProvider, useOnboarding } from '../features/onboarding/OnboardingProvider'
import { ShopProvider, useShop } from '../features/shop/ShopProvider'
import { i18nReady } from '../i18n'
import { ThemeProvider, useTheme } from '../theme'

// Order of screens: onboarding (first launch only) -> auth -> tabs. Expo Router hides the screens the user may not open yet.
function Routes() {
  const { ready: authReady, signedIn } = useAuth()
  const { ready: onboardingReady, done } = useOnboarding()
  const { approved } = useShop()
  const [i18nLoaded, setI18nLoaded] = useState(false)
  const { colors, mode } = useTheme()

  useEffect(() => {
    i18nReady.then(() => setI18nLoaded(true))
  }, [])

  // The navigator has its own colors (light by default) that show behind screens while they move.
  // Use the app colors there too, and paint the window behind everything, so no white flash appears between pages.
  const navigationTheme = useMemo(() => {
    const base = mode === 'dark' ? DarkTheme : DefaultTheme
    return { ...base, colors: { ...base.colors, background: colors.bg, card: colors.card, border: colors.border, text: colors.text, primary: colors.gold } }
  }, [mode, colors])

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.bg).catch(() => {})
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.documentElement.style.backgroundColor = colors.bg
  }, [colors.bg])

  if (!authReady || !onboardingReady || !i18nLoaded) return null

  // contentStyle: without our own background the stack shows a light default for a moment while moving between screens.
  return (
    <NavigationThemeProvider value={navigationTheme}>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!done}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={done && !signedIn}>
        <Stack.Screen name="auth" />
      </Stack.Protected>
      <Stack.Protected guard={done && signedIn && approved}>
        <Stack.Screen name="(shop)" />
        <Stack.Screen name="account-settings" />
        <Stack.Screen name="product-form" />
        <Stack.Screen name="shop-offers" />
        <Stack.Screen name="shop-reviews" />
      </Stack.Protected>
      <Stack.Protected guard={done && signedIn && !approved}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Protected guard={done && signedIn}>
        <Stack.Screen name="add-piece" />
        <Stack.Screen name="piece/[id]" />
        <Stack.Screen name="scan-invoice" />
        <Stack.Screen name="marketplace/shop/[id]" />
        <Stack.Screen name="marketplace/product/[id]" />
        <Stack.Screen name="order/[id]" />
        <Stack.Screen name="my-orders" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="making-charges" />
        <Stack.Screen name="buy-sell" />
        <Stack.Screen name="break-even" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="price-check" />
        <Stack.Screen name="shop" />
        <Stack.Screen name="consents" />
        <Stack.Screen name="privacy" />
      </Stack.Protected>
    </Stack>
    </NavigationThemeProvider>
  )
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <OnboardingProvider>
          <AuthProvider>
            <ShopProvider>
              <Routes />
            </ShopProvider>
          </AuthProvider>
        </OnboardingProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  )
}
