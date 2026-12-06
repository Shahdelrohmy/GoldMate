import 'react-native-url-polyfill/auto'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Platform } from 'react-native'
import { createClient } from '@supabase/supabase-js'

const url = process.env.EXPO_PUBLIC_SUPABASE_URL
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY

// On the web server (SSR) there is no window, so the session must not be read from storage there.
const isServer = Platform.OS === 'web' && typeof window === 'undefined'

// null when the keys are not in .env yet (TL shares them privately). The app then runs in local dev mode.
export const supabase =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: {
          storage: isServer ? undefined : AsyncStorage, // keeps the session after the app is closed
          autoRefreshToken: !isServer,
          persistSession: !isServer,
          detectSessionInUrl: false,
        },
      })
    : null
