import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { apiFetch } from '../lib/api'
import { supabase } from '../lib/supabase'

// signedOut -> (login) -> checking -> admin | denied | error.
// The role is NEVER read from the browser: GET /me asks the API, which reads it from the database.
export type AuthState = 'loading' | 'signedOut' | 'checking' | 'admin' | 'denied' | 'error'

type AuthContextValue = {
  state: AuthState
  email: string | null
  signIn: (email: string, password: string) => Promise<boolean>
  signOut: () => Promise<void>
  recheck: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(supabase ? 'loading' : 'signedOut')
  const [email, setEmail] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  // Keep the session in sync (first load, sign in, sign out, token refresh).
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user.email ?? null)
      setState(session ? 'checking' : 'signedOut')
    })
    return () => data.subscription.unsubscribe()
  }, [])

  // Role gate: only role=admin gets in.
  useEffect(() => {
    if (state !== 'checking') return
    let cancelled = false
    apiFetch<{ id: string; role: string }>('/me')
      .then((me) => {
        if (!cancelled) setState(me.role === 'admin' ? 'admin' : 'denied')
      })
      .catch((error: { status?: number }) => {
        // 401 = the token is not valid: treat as signed out. Anything else = cannot check.
        if (!cancelled) setState(error.status === 401 ? 'signedOut' : 'error')
      })
    return () => {
      cancelled = true
    }
  }, [state, attempt])

  const signIn = useCallback(async (mail: string, password: string) => {
    if (!supabase) return false
    const { error } = await supabase.auth.signInWithPassword({ email: mail, password })
    return !error
  }, [])

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut()
    setState('signedOut')
    setEmail(null)
  }, [])

  const recheck = useCallback(() => {
    setState('checking')
    setAttempt((n) => n + 1)
  }, [])

  const value = useMemo(() => ({ state, email, signIn, signOut, recheck }), [state, email, signIn, signOut, recheck])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
